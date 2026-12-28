/**
 * POST /api/webhook
 * Stripe webhook handler — listens for:
 *   checkout.session.completed  — credit customer on purchase
 *   charge.refunded             — deduct credits proportional to refund (H2);
 *                                 a report or College Pass refund revokes it instead
 *   charge.dispute.created      — lock customer account on chargeback (H2)
 *
 * Security model:
 *   1. Reject any request without a valid Stripe v1 signature.
 *   2. Per-event idempotency on event.id (Stripe retries at-least-once).
 *   3. Per-session idempotency on stripe_session_id for purchase events.
 *
 * Required env vars: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, DB
 */

import { json, handleOptions, stripeGet, verifyStripeWebhook } from "../_shared/jwt.js";
import { canonicalCustomerId, emailIfFree } from "../_shared/customers.js";
import { refundCreditsDelta } from "../_shared/billing-math.js";

const PACK_CREDITS = {
  starter: 5_000,
  value:   10_000,
  pro:     15_000,
};

// Products sold for an entitlement, not credits: packId → ledger row type.
const PRODUCT_TYPE = {
  report:  "report_purchase",
  college: "college_purchase",
};

// packId → ledger row type that ends the product after a refund. The report uses a
// zero-amount 'refund' row (credit refunds are never zero), so the type CHECK on the
// live table needs no rebuild. report-unlock.js reads it.
const PRODUCT_REVOKE_TYPE = {
  report:  "refund",
  college: "college_revoke",
};

export function onRequestOptions() {
  return handleOptions();
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    console.error("[webhook] STRIPE_WEBHOOK_SECRET not configured");
    return json({ error: "Webhook secret not configured" }, 500);
  }
  if (!env.STRIPE_SECRET_KEY) return json({ error: "STRIPE_SECRET_KEY not configured" }, 500);
  if (!env.DB)                return json({ error: "D1 not bound" }, 500);

  // Read raw body BEFORE JSON.parse — signature is computed against the raw bytes.
  const rawBody = await request.text();
  const sigHdr  = request.headers.get("Stripe-Signature");

  try {
    await verifyStripeWebhook(rawBody, sigHdr, env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    console.error("[webhook] Signature verification failed:", e.message);
    return json({ error: "Invalid signature" }, 400);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  // Per-event idempotency. The row is written by each handler in the SAME batch as
  // its work (see markSeen), so a worker that dies midway leaves no row behind and
  // Stripe's retry does the work.
  try {
    const seen = await env.DB.prepare("SELECT event_id FROM webhook_events WHERE event_id = ?").bind(event.id).first();
    if (seen) {
      console.log("[webhook] Duplicate event.id, ignored:", event.id);
      return json({ received: true, note: "duplicate event" });
    }
    return await dispatch(event, env);
  } catch (e) {
    console.error("[webhook] handler threw:", e.message);
    return json({ error: "Internal error" }, 500);   // Stripe retries
  }
}

// Plain INSERT on purpose: if two deliveries race, the second one's whole batch
// fails on the primary key and rolls back, so nothing is granted twice.
function markSeen(env, event) {
  return env.DB.prepare(
    "INSERT INTO webhook_events (event_id, event_type, received_at) VALUES (?, ?, unixepoch())"
  ).bind(event.id, event.type);
}

function dispatch(event, env) {
  switch (event.type) {
    case "checkout.session.completed":
      return handleCheckoutCompleted(event, env);
    case "charge.refunded":
      return handleChargeRefunded(event, env);
    case "charge.dispute.created":
      return handleDisputeCreated(event, env);
    case "charge.dispute.closed":
      return handleDisputeClosed(event, env);
    default:
      return json({ received: true });
  }
}

// ─── checkout.session.completed ──────────────────────────────────────────────

async function handleCheckoutCompleted(event, env) {
  const sessionId = event.data?.object?.id;
  if (!sessionId) return json({ error: "No session ID in event" }, 400);

  // Re-fetch the session via Stripe API — defense in depth against spoofed payloads.
  let session;
  try {
    session = await stripeGet(env.STRIPE_SECRET_KEY, `/checkout/sessions/${sessionId}`);
  } catch (e) {
    console.error("[webhook] Stripe session lookup failed:", e.message);
    return json({ error: "Stripe verification failed" }, 500);
  }

  if (session.payment_status !== "paid") {
    return json({ received: true, note: "payment_status not paid" });
  }

  // A signed-in repeat buyer's new Stripe id is folded into their existing row.
  const customerId = await canonicalCustomerId(env.DB, session.customer, session.metadata?.accountId);
  const email      = await emailIfFree(env.DB, customerId, session.customer_details?.email ?? session.customer_email ?? null);
  const packId     = session.metadata?.packId;
  const credits    = PACK_CREDITS[packId] ?? 0;

  if (!customerId) {
    console.error("[webhook] No customer on session:", sessionId);
    return json({ received: true, note: "no customer" });
  }
  // ── The printable report, sold as a product rather than as credits ──────────
  // It burns ZERO tokens — the whole document is computed client-side from the
  // engines — so pricing it in a currency that means "AI usage" was a category
  // error. It also forced a buyer who only wants the report to first understand
  // credits, buy a pack, and spend a slice of it.
  //
  // Handled BEFORE the credits path because `PACK_CREDITS` has no entry for it,
  // so it would otherwise fall into the "unknown pack" rejection below and the
  // customer would have paid for nothing.
  // The College Pass takes the same path: a zero-credit entitlement row.
  const productType = PRODUCT_TYPE[packId];
  if (productType) {
    try {
      const existing = await env.DB.prepare(
        "SELECT id FROM credit_transactions WHERE stripe_session_id = ? AND type = ?"
      ).bind(sessionId, productType).first();
      if (existing) return json({ received: true, note: `${packId} already granted` });

      await env.DB.batch([
        markSeen(env, event),
        // The customer row must exist for the unlock lookup to find anything, but
        // this grants NO credits — amount 0 keeps the ledger honest about what was
        // actually bought, and report-unlock.js keys off the row's type, not a balance.
        env.DB.prepare(`
          INSERT INTO customers (stripe_customer_id, email, credits)
          VALUES (?, ?, 0)
          ON CONFLICT(stripe_customer_id) DO UPDATE SET
            email      = COALESCE(excluded.email, email),
            updated_at = unixepoch()
        `).bind(customerId, email),
        env.DB.prepare(`
          INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
          VALUES (?, ?, 0, ?)
        `).bind(customerId, productType, sessionId),
      ]);
      console.log(`[webhook] ${packId} purchased by ${customerId}`);
    } catch (e) {
      console.error(`[webhook] ${packId} grant failed:`, e.message);
      return json({ error: "Database error" }, 500);
    }
    return json({ received: true });
  }

  if (credits === 0) {
    console.error("[webhook] Unknown packId:", packId);
    return json({ received: true, note: "unknown pack" });
  }

  // Session-level idempotency (belt + suspenders on top of event.id dedup).
  try {
    const existing = await env.DB.prepare(
      "SELECT id FROM credit_transactions WHERE stripe_session_id = ? AND type = 'purchase'"
    ).bind(sessionId).first();
    if (existing) {
      console.log("[webhook] Already processed:", sessionId);
      return json({ received: true });
    }
  } catch (e) {
    console.error("[webhook] Idempotency check failed:", e.message);
  }

  try {
    await env.DB.batch([
        markSeen(env, event),
      env.DB.prepare(`
        INSERT INTO customers (stripe_customer_id, email, credits)
        VALUES (?, ?, ?)
        ON CONFLICT(stripe_customer_id) DO UPDATE SET
          email      = COALESCE(excluded.email, email),
          credits    = credits + excluded.credits,
          updated_at = unixepoch()
      `).bind(customerId, email, credits),
      env.DB.prepare(`
        INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
        VALUES (?, 'purchase', ?, ?)
      `).bind(customerId, credits, sessionId),
    ]);
    console.log(`[webhook] Credited ${credits} to ${customerId} (pack: ${packId})`);
  } catch (e) {
    console.error("[webhook] D1 write failed:", e.message);
    return json({ error: "Database error" }, 500);
  }

  return json({ received: true });
}

// ─── charge.refunded ─────────────────────────────────────────────────────────

async function handleChargeRefunded(event, env) {
  const charge     = event.data?.object;
  const customerId = await canonicalCustomerId(env.DB, charge?.customer);

  if (!customerId) {
    console.error("[webhook] charge.refunded: no customer on charge");
    return json({ received: true, note: "no customer" });
  }

  // Per-event idempotency, independent of the webhook_events table (which may be
  // absent on a DB migrated before it existed). We stamp event.id into the audit
  // row's stripe_session_id and refuse to process the same event.id twice.
  if (await alreadyProcessed(env, event.id, "refund")) {
    return json({ received: true, note: "duplicate refund event" });
  }

  // A refunded product (report, College Pass) ends that product; it never touches
  // the credit balance. Any refund amount revokes (each is a single item).
  // The row carries the refunded checkout's session id, so other purchases stay open. Looked up
  // per refund, because the charge does not carry the checkout's packId.
  if (charge?.payment_intent) {
    let sessions;
    try {
      sessions = await stripeGet(env.STRIPE_SECRET_KEY, `/checkout/sessions?payment_intent=${encodeURIComponent(charge.payment_intent)}&limit=1`);
    } catch (e) {
      console.error("[webhook] charge.refunded: session lookup failed:", e.message);
      return json({ error: "Stripe lookup failed" }, 500);   // Stripe retries
    }
    const sessionId = sessions?.data?.[0]?.id;
    const packId = sessions?.data?.[0]?.metadata?.packId;
    const revokeType = PRODUCT_REVOKE_TYPE[packId];
    if (revokeType) {
      if (await alreadyProcessed(env, sessionId, revokeType)) {
        return json({ received: true, note: `duplicate ${packId} refund event` });
      }
      try {
        await env.DB.batch([
          markSeen(env, event),
          env.DB.prepare(`
            INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
            VALUES (?, ?, 0, ?)
          `).bind(customerId, revokeType, sessionId),
        ]);
      } catch (e) {
        console.error(`[webhook] ${packId} revoke failed:`, e.message);
        return json({ error: "Database error" }, 500);
      }
      console.log(`[webhook] ${packId} refunded, revoked for ${customerId}`);
      return json({ received: true });
    }
  }

  // Credits to deduct for *this* event only (handles partial refunds via the
  // previous_attributes delta — see refundCreditsDelta).
  const deltaCents      = (charge.amount_refunded ?? 0) - (event.data?.previous_attributes?.amount_refunded ?? 0);
  const creditsToDeduct = refundCreditsDelta(
    charge.amount_refunded,
    event.data?.previous_attributes?.amount_refunded
  );

  if (creditsToDeduct <= 0) {
    console.log("[webhook] charge.refunded: no new credit delta, skipping");
    return json({ received: true, note: "no delta" });
  }

  try {
    await env.DB.batch([
        markSeen(env, event),
      env.DB.prepare(`
        UPDATE customers
        SET credits = MAX(0, credits - ?), updated_at = unixepoch()
        WHERE stripe_customer_id = ?
      `).bind(creditsToDeduct, customerId),
      env.DB.prepare(`
        INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
        VALUES (?, 'refund', ?, ?)
      `).bind(customerId, -creditsToDeduct, event.id ?? null),
    ]);
    console.log(`[webhook] Refund: deducted ${creditsToDeduct} credits from ${customerId} ($${(deltaCents / 100).toFixed(2)} refunded)`);
  } catch (e) {
    console.error("[webhook] charge.refunded D1 write failed:", e.message);
    return json({ error: "Database error" }, 500);
  }

  return json({ received: true });
}

// Secondary idempotency guard: has this exact event.id already produced an audit
// row of the given type? Independent of the webhook_events dedup table so refund/
// dispute handlers stay safe even if that table was never migrated in.
async function alreadyProcessed(env, eventId, type) {
  if (!eventId) return false;
  try {
    const row = await env.DB.prepare(
      "SELECT id FROM credit_transactions WHERE stripe_session_id = ? AND type = ?"
    ).bind(eventId, type).first();
    return !!row;
  } catch (e) {
    console.warn("[webhook] idempotency pre-check failed:", e.message);
    return false;
  }
}

// ─── charge.dispute.created ───────────────────────────────────────────────────

async function handleDisputeCreated(event, env) {
  const dispute  = event.data?.object;
  const chargeId = dispute?.charge;

  if (!chargeId) {
    console.error("[webhook] charge.dispute.created: no charge ID on dispute");
    return json({ received: true, note: "no charge" });
  }

  // Disputes don't carry the customer directly — fetch the charge to resolve it.
  let charge;
  try {
    charge = await stripeGet(env.STRIPE_SECRET_KEY, `/charges/${chargeId}`);
  } catch (e) {
    console.error("[webhook] charge.dispute.created: charge lookup failed:", e.message);
    return json({ error: "Charge lookup failed" }, 500);
  }

  const customerId = await canonicalCustomerId(env.DB, charge.customer);
  if (!customerId) {
    console.error("[webhook] charge.dispute.created: no customer on charge", chargeId);
    return json({ received: true, note: "no customer on charge" });
  }

  if (await alreadyProcessed(env, event.id, "dispute_lock")) {
    return json({ received: true, note: "duplicate dispute event" });
  }

  try {
    await env.DB.batch([
        markSeen(env, event),
      env.DB.prepare(`
        UPDATE customers
        SET status = 'disputed', updated_at = unixepoch()
        WHERE stripe_customer_id = ?
      `).bind(customerId),
      env.DB.prepare(`
        INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
        VALUES (?, 'dispute_lock', 0, ?)
      `).bind(customerId, event.id ?? null),
    ]);
    console.log(`[webhook] Dispute lock: suspended customer ${customerId} (charge: ${chargeId})`);
  } catch (e) {
    console.error("[webhook] charge.dispute.created D1 write failed:", e.message);
    return json({ error: "Database error" }, 500);
  }

  return json({ received: true });
}

// ─── charge.dispute.closed ────────────────────────────────────────────────────
// A dispute that closes in the merchant's favor ('won') should lift the account
// lock — otherwise a customer who wins is suspended forever. A 'lost' dispute
// leaves the account suspended (the chargeback stands). 'warning_closed' and
// other non-final states are ignored.

async function handleDisputeClosed(event, env) {
  const dispute  = event.data?.object;
  const chargeId = dispute?.charge;
  const status   = dispute?.status; // 'won' | 'lost' | 'warning_closed' | ...

  if (status !== "won") {
    return json({ received: true, note: `dispute closed as '${status}' — lock unchanged` });
  }
  if (!chargeId) {
    console.error("[webhook] charge.dispute.closed: no charge ID on dispute");
    return json({ received: true, note: "no charge" });
  }

  let charge;
  try {
    charge = await stripeGet(env.STRIPE_SECRET_KEY, `/charges/${chargeId}`);
  } catch (e) {
    console.error("[webhook] charge.dispute.closed: charge lookup failed:", e.message);
    return json({ error: "Charge lookup failed" }, 500);
  }

  const customerId = await canonicalCustomerId(env.DB, charge.customer);
  if (!customerId) {
    return json({ received: true, note: "no customer on charge" });
  }

  if (await alreadyProcessed(env, event.id, "dispute_release")) {
    return json({ received: true, note: "duplicate dispute-closed event" });
  }

  try {
    await env.DB.batch([
        markSeen(env, event),
      // Only lift the lock if it's still 'disputed' — never resurrect an account
      // suspended for some other reason.
      env.DB.prepare(`
        UPDATE customers
        SET status = 'active', updated_at = unixepoch()
        WHERE stripe_customer_id = ? AND status = 'disputed'
      `).bind(customerId),
      env.DB.prepare(`
        INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id)
        VALUES (?, 'dispute_release', 0, ?)
      `).bind(customerId, event.id ?? null),
    ]);
    console.log(`[webhook] Dispute won: reactivated customer ${customerId} (charge: ${chargeId})`);
  } catch (e) {
    console.error("[webhook] charge.dispute.closed D1 write failed:", e.message);
    return json({ error: "Database error" }, 500);
  }

  return json({ received: true });
}
