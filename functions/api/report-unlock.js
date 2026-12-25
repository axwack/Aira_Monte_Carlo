/**
 * GET /api/report-unlock
 * Header: Authorization: Bearer <jwt>
 *
 * Says whether this customer may open the printable report. The report is a
 * separate one-time purchase (owner ruling, 2026-12-25): credits never open it,
 * so there is no POST here. The answer comes from the ledger, never from the
 * browser. 24-hour windows bought with credits before that ruling still run out
 * on their own time.
 *
 * Required env vars: JWT_SECRET, DB.
 */

import { json, handleOptions, verifyJWT } from "../_shared/jwt.js";
import { canonicalCustomerId } from "../_shared/customers.js";

const UNLOCK_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

export function onRequestOptions() {
  return handleOptions();
}

// Authenticate and return the customerId, or a Response to return as-is.
async function authenticate(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ") || !env.JWT_SECRET) {
    return { error: json({ error: "Authorization required" }, 401) };
  }
  let payload;
  try {
    payload = await verifyJWT(authHeader.slice(7), env.JWT_SECRET);
  } catch {
    return { error: json({ error: "Invalid or expired token" }, 401) };
  }
  // A token minted before a customer merge carries the merged-away id.
  const customerId = env.DB ? await canonicalCustomerId(env.DB, payload.customerId) : payload.customerId;
  return { customerId };
}

/**
 * The active unlock window, derived from the ledger rather than the client.
 * Returns { unlocked, unlockedUntil } where unlockedUntil is an ISO string or
 * null. A 'report_unlock' row younger than UNLOCK_WINDOW_MS means still open.
 */
async function currentUnlockWindow(db, customerId) {
  // A DIRECT PURCHASE NEVER EXPIRES.
  //
  // Checked first and separately so a purchase can never be aged out by the
  // window logic below, which only serves old credit unlocks.
  //
  // Also deliberately independent of the credit balance: a report buyer may hold
  // zero credits and must still be able to open what they bought.
  //
  // Two things do end it: a chargeback on the account, or a refund (webhook.js writes
  // a zero-amount 'refund' row; credit refunds are never zero).
  const cust = await db.prepare("SELECT status FROM customers WHERE stripe_customer_id = ?").bind(customerId).first();
  if (cust?.status === "disputed") return { unlocked: false, unlockedUntil: null };

  const bought = await db.prepare(`
    SELECT id FROM credit_transactions AS buy
    WHERE customer_id = ? AND type = 'report_purchase'
      AND NOT EXISTS (
        SELECT 1 FROM credit_transactions
        WHERE customer_id = buy.customer_id AND type = 'refund' AND amount = 0 AND id > buy.id
      )
    LIMIT 1
  `).bind(customerId).first();
  if (bought?.id) return { unlocked: true, unlockedUntil: null, permanent: true };

  const row = await db.prepare(`
    SELECT created_at FROM credit_transactions
    WHERE customer_id = ? AND type = 'report_unlock'
    ORDER BY created_at DESC LIMIT 1
  `).bind(customerId).first();

  if (!row?.created_at) return { unlocked: false, unlockedUntil: null };

  const untilMs = row.created_at * 1000 + UNLOCK_WINDOW_MS;
  return untilMs > Date.now()
    ? { unlocked: true,  unlockedUntil: new Date(untilMs).toISOString() }
    : { unlocked: false, unlockedUntil: null };
}

/**
 * GET /api/report-unlock — read the current window without charging.
 * The UI calls this so "is the report unlocked?" is answered by the ledger
 * rather than by a localStorage flag the user can edit.
 */
export async function onRequestGet({ request, env }) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  if (!env.DB) return json({ error: "D1 database not bound — check Pages bindings" }, 500);

  try {
    const window = await currentUnlockWindow(env.DB, auth.customerId);
    return json(window);
  } catch (e) {
    console.error("[report-unlock] window lookup failed:", e.message);
    return json({ error: "Database error: " + e.message }, 500);
  }
}
