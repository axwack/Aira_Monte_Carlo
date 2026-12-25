/**
 * POST /api/analyze
 * Body: { type, values, mcResults?, question?, history?, cards?, findings? }
 * Header (billing mode): Authorization: Bearer <jwt>
 *
 * Dual-mode:
 *   - JWT present  → use server GEMINI_API_KEY, check/deduct D1 credits
 *   - No JWT       → BYOK: use body.apiKey or env.GEMINI_API_KEY (legacy)
 *
 * Required env vars: GEMINI_API_KEY, JWT_SECRET (billing), DB (billing)
 */

import { json, handleOptions, verifyJWT } from "../_shared/jwt.js";
import { canonicalCustomerId } from "../_shared/customers.js";
// Prompts and answer checks live in one file the browser also uses. Pages bundles it from src/.
import { planFacts, notesRequest, mergeNotes, livePrompt, parseLiveCards, wordingPrompt } from "../../src/ai/aiRequests.js";
import { HELP_CHAT_RULES } from "../../src/helpChat.js";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Pinned, so answers cannot change under us and the price stays under the owner's
// $1 per million input tokens (gemini-flash-latest goes to $1.50 on 2027-01-01).
// Google retires ids without warning, so a 404 falls back to the rolling alias:
// a retirement becomes an upgrade, not an outage. Retest before changing the pin.
const MODEL          = "gemini-3.5-flash-lite";
const MODEL_FALLBACK = "gemini-flash-lite-latest";
const RAW_TOKENS_PER_CREDIT = 1_000;  // must match src/billing/credits.js
// Refuse calls if balance is below this. Set above the expected max single-call
// cost so a parallel-request overdraft can't open more than one call's worth of
// free spend. Typical Gemini health/narrative call uses ~30-60 credits; 50 here
// caps the worst-case parallel overdraft to ~1 free call's value.
const MIN_CREDITS_GUARD  = 50;

// ─── Gemini helpers ───────────────────────────────────────────────────────────

// usageBucket is a per-request array; callGemini pushes usageMetadata into it.
// This avoids module-level state and is concurrent-request safe.
async function callGemini(apiKey, model, payload, usageBucket) {
  const url = `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    // gemini-flash-lite-latest answers HTTP 400 to thinkingBudget:0 (found 2026-11-12).
    // Retry once without it; a 400 is not billed, so a failed first try costs nothing.
    if (res.status === 400 && payload.generationConfig?.thinkingConfig) {
      const { thinkingConfig, ...generationConfig } = payload.generationConfig;
      return callGemini(apiKey, model, { ...payload, generationConfig }, usageBucket);
    }
    if (res.status === 404 && model !== MODEL_FALLBACK) return callGemini(apiKey, MODEL_FALLBACK, payload, usageBucket);
    const err = await res.text();
    throw new Error(`Gemini ${res.status}: ${err}`);
  }
  const data = await res.json();
  if (data.usageMetadata) usageBucket.push(data.usageMetadata);
  return data;
}

function geminiFnCall(apiKey, model, maxTokens, systemText, userText, fnDecl, usageBucket) {
  return callGemini(apiKey, model, {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    tools: [{ functionDeclarations: [fnDecl] }],
    toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: [fnDecl.name] } },
    generationConfig: { maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } },
  }, usageBucket);
}

function getFnArgs(res) {
  return res.candidates?.[0]?.content?.parts?.[0]?.functionCall?.args || {};
}

function getText(res) {
  return res.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

// ─── Handlers ───────────────────────────────────────────────────────────────

async function handleActionPlan(apiKey, values, mcResults, cards, usageBucket) {
  const facts = planFacts(values, mcResults);
  const req = notesRequest(facts, cards);
  const res = await geminiFnCall(apiKey, MODEL, 2048, req.system, req.user, req.declaration, usageBucket);
  return { cards: mergeNotes(cards, getFnArgs(res), facts) };
}

// "Your Plan in Plain English" wording. The caller sends sentences with blanks
// where the figures go; the browser fills them and rejects anything off the rules.
async function handlePlanWording(apiKey, findings, usageBucket) {
  const list = (Array.isArray(findings) ? findings : []).slice(0, 10).map((f) => String(f).slice(0, 500));
  if (!list.length) throw new Error("Missing findings");
  const res = await callGemini(apiKey, MODEL, {
    contents: [{ role: "user", parts: [{ text: wordingPrompt(list) }] }],
    generationConfig: { maxOutputTokens: 800 },
  }, usageBucket);
  return { text: getText(res) };
}

// Help chat: grounded on at most 3 help entries the client picked. Every input is
// clamped here because the entries come from the caller, and the caller's credits
// (or the operator's key) pay for the tokens.
async function handleHelpChat(apiKey, question, history, helpEntries, usageBucket) {
  const q = String(question || "").slice(0, 500);
  if (!q.trim()) throw new Error("Missing question");
  const entries = (Array.isArray(helpEntries) ? helpEntries : []).slice(0, 3)
    .map(e => `[${String(e?.id || "").slice(0, 60)}] ${String(e?.title || "").slice(0, 120)}\n${String(e?.text || "").slice(0, 1500)}`)
    .join("\n\n");
  const contents = [
    ...(Array.isArray(history) ? history : []).slice(-4).map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content || "").slice(0, 800) }],
    })),
    { role: "user", parts: [{ text: q }] },
  ];
  const res = await callGemini(apiKey, MODEL, {
    systemInstruction: { parts: [{ text: `${HELP_CHAT_RULES}\n\nHELP ENTRIES:\n${entries || "(none)"}` }] },
    contents,
    generationConfig: { maxOutputTokens: 400 },
  }, usageBucket);
  return { text: getText(res) };
}

async function handleTimeSensitive(apiKey, values, usageBucket) {
  const res = await callGemini(apiKey, MODEL, {
    contents: [{ role: "user", parts: [{ text: livePrompt(values) }] }],
    tools:    [{ google_search: {} }],
    generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } },
  }, usageBucket);
  const live = parseLiveCards(res.candidates?.[0]);
  console.log("[timesensitive] cards with a source:", live.cards.length, "| finish:", res.candidates?.[0]?.finishReason);
  return live;
}

// ─── D1 credit deduction ──────────────────────────────────────────────────────

async function deductD1Credits(db, customerId, rawTokens) {
  const creditCost = Math.ceil(rawTokens / RAW_TOKENS_PER_CREDIT);
  if (creditCost <= 0) return { creditsUsed: 0, creditsRemaining: null, txnId: null, deducted: false };

  // Audit fix C4: atomic conditional UPDATE. The WHERE clause guarantees we
  // only deduct when balance covers the cost. meta.changes === 0 means a
  // concurrent request already drained the balance below the threshold; we
  // record the overdraft as an audit row so reconciliation can detect drift
  // between customer.credits and SUM(credit_transactions.amount).
  const upd = await db.prepare(`
    UPDATE customers
    SET credits    = credits - ?,
        updated_at = unixepoch()
    WHERE stripe_customer_id = ? AND credits >= ?
  `).bind(creditCost, customerId, creditCost).run();

  const deducted = upd.meta?.changes === 1;

  // Balance is above the pre-call guard but below this call's cost: take what is
  // left. Without this the balance never moves and every later call is free.
  if (!deducted) {
    await db.prepare(
      "UPDATE customers SET credits = 0, updated_at = unixepoch() WHERE stripe_customer_id = ?"
    ).bind(customerId).run();
  }

  // Capture last_row_id so AI-2 can reference this deduction row in its refund.
  const ins = await db.prepare(`
    INSERT INTO credit_transactions (customer_id, type, amount, raw_tokens)
    VALUES (?, ?, ?, ?)
  `).bind(
    customerId,
    deducted ? "deduct" : "overdraft",
    -creditCost,
    rawTokens
  ).run();

  if (!deducted) {
    console.warn(`[analyze] overdraft for ${customerId}: cost=${creditCost} raw_tokens=${rawTokens}`);
  }

  const row = await db.prepare(
    "SELECT credits FROM customers WHERE stripe_customer_id = ?"
  ).bind(customerId).first();

  return {
    creditsUsed: creditCost,
    creditsRemaining: row?.credits ?? null,
    txnId: ins.meta?.last_row_id ?? null,
    deducted,
  };
}

// ─── AI-2: Refund on empty/unusable result ────────────────────────────────────

// Returns true when Gemini responded but with no usable structured data,
// meaning the user was charged tokens but got nothing actionable.
function isEmptyResult(type, result) {
  if (!result) return true;
  switch (type) {
    case "helpchat":      return !result.text;
    case "timesensitive": return !result.cards || result.cards.length === 0;
    case "planwording":   return !result.text;
    // No note passed the figure check: the user paid for nothing they can read.
    case "actionplan":    return !(result.cards || []).some((c) => c.aiNote);
    default:              return false;
  }
}

// Issues a compensating credit for a failed AI call. Keyed to the deduction
// transaction id (stored in stripe_session_id column) so retries are idempotent.
async function refundD1Credits(db, customerId, creditCost, deductTxnId) {
  if (creditCost <= 0 || !deductTxnId) return;
  const ref = String(deductTxnId);

  const existing = await db.prepare(
    "SELECT id FROM credit_transactions WHERE customer_id = ? AND type = 'refund' AND stripe_session_id = ?"
  ).bind(customerId, ref).first();
  if (existing) {
    console.log(`[analyze] AI-2 refund already issued for deduct txn ${ref}`);
    return;
  }

  await db.batch([
    db.prepare(
      "UPDATE customers SET credits = credits + ?, updated_at = unixepoch() WHERE stripe_customer_id = ?"
    ).bind(creditCost, customerId),
    db.prepare(
      "INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id) VALUES (?, 'refund', ?, ?)"
    ).bind(customerId, creditCost, ref),
  ]);
  console.log(`[analyze] AI-2 refunded ${creditCost} credits to ${customerId} (deduct txn ${ref})`);
}

// ─── Main handler ────────────────────────────────────────────────────────────

export function onRequestOptions() {
  return handleOptions();
}

export async function onRequestPost(ctx) {
  const work = analyze(ctx);
  // Keep running if the visitor closes the tab, so reserved credits are settled.
  // shortcut: Cloudflare allows 30s after a disconnect; a slower Gemini call can still
  // lose its reservation. Upgrade to a ledger row per reservation if that shows up.
  ctx.waitUntil?.(work.catch(() => {}));
  return work;
}

async function analyze({ request, env }) {
  let body;
  try { body = await request.json(); }
  catch { return json({ error: "Invalid JSON" }, 400); }

  // ── Auth: try to extract JWT for billing mode ──────────────────────────
  const authHeader = request.headers.get("Authorization") || "";
  let customerId  = null;

  if (authHeader.startsWith("Bearer ") && env.JWT_SECRET) {
    try {
      const payload = await verifyJWT(authHeader.slice(7), env.JWT_SECRET);
      customerId = payload.customerId;
    } catch {
      return json({ error: "Invalid or expired token" }, 401);
    }
  }

  // ── API key: billing uses server key, BYOK uses request/env key ───────────
  // Never fall back to env.GEMINI_API_KEY without a verified customer: that would
  // let any anonymous caller spend the operator's key for free.
  const apiKey = customerId ? env.GEMINI_API_KEY : body.apiKey;

  if (!apiKey) {
    return json({ error: customerId
      ? "Server AI key not configured"
      : "No API key — add your Gemini API key in Profile → Assumptions" }, customerId ? 500 : 401);
  }

  // ── Pre-call balance check + reservation (billing mode only) ───────────
  // The post-call deduction below is an atomic conditional UPDATE, but it only
  // runs AFTER the (expensive) Gemini call — too late to stop concurrent
  // requests from the same customer all passing a plain balance SELECT and
  // all triggering a real paid Gemini call before any of them is charged.
  // Reserving MIN_CREDITS_GUARD atomically up front closes that race: once
  // in-flight reservations consume the balance, further concurrent requests
  // fail here, before the Gemini call, not after.
  let reserved = false;
  if (customerId && env.DB) {
    // A token minted before a customer merge carries the merged-away id.
    customerId = await canonicalCustomerId(env.DB, customerId);
    const customer = await env.DB.prepare(
      "SELECT credits, status FROM customers WHERE stripe_customer_id = ?"
    ).bind(customerId).first();

    // Suspended-account check MUST precede the balance check: a disputed account
    // that is also drained should see "Account suspended" (403), not the
    // misleading "Insufficient credits" (402).
    if (customer && customer.status === "disputed") {
      return json({ error: "Account suspended. Please contact support." }, 403);
    }
    const reserve = await env.DB.prepare(
      "UPDATE customers SET credits = credits - ? WHERE stripe_customer_id = ? AND credits >= ?"
    ).bind(MIN_CREDITS_GUARD, customerId, MIN_CREDITS_GUARD).run();
    if (reserve.meta?.changes !== 1) {
      return json({ error: "Insufficient AiRA credits. Please purchase a credit pack to continue." }, 402);
    }
    reserved = true;
  }
  const releaseReservation = async () => {
    if (!reserved) return;
    reserved = false;
    await env.DB.prepare(
      "UPDATE customers SET credits = credits + ? WHERE stripe_customer_id = ?"
    ).bind(MIN_CREDITS_GUARD, customerId).run()
      .catch(e => console.error("[analyze] reservation release failed:", e.message));
  };

  const { type, values, mcResults, question, history, cards } = body;
  if (!type || !values) { await releaseReservation(); return json({ error: "Missing type or values" }, 400); }

  // ── Gemini call ──────────────────────────────────────────────────
  const usageBucket = [];
  let result;

  try {
    switch (type) {
      case "actionplan":    result = await handleActionPlan(apiKey, values, mcResults, cards || [], usageBucket); break;
      case "helpchat":      result = await handleHelpChat(apiKey, question, history, body.helpEntries, usageBucket); break;
      case "timesensitive": result = await handleTimeSensitive(apiKey, values, usageBucket); break;
      case "planwording":   result = await handlePlanWording(apiKey, body.findings, usageBucket); break;
      default:              await releaseReservation(); return json({ error: `Unknown type: ${type}` }, 400);
    }
  } catch (err) {
    await releaseReservation();
    console.error(`[analyze] ${type} failed:`, err.message);
    return json({ error: err.message }, 502);
  }

  // Settle the reservation before the real, token-based deduction below so
  // deductD1Credits sees the customer's true pre-call balance.
  await releaseReservation();

  // ── Post-call credit deduction (billing mode only) ────────────────────
  let creditsUsed = 0;
  let creditsRemaining = null;
  let deductTxnId = null;
  let wasDeducted = false;
  if (customerId && env.DB && usageBucket.length > 0) {
    const rawTokens = usageBucket.reduce((sum, u) => sum + (u.totalTokenCount || 0), 0);
    try {
      ({ creditsUsed, creditsRemaining, txnId: deductTxnId, deducted: wasDeducted } = await deductD1Credits(env.DB, customerId, rawTokens));
    } catch (e) {
      console.error("[analyze] D1 deduction failed:", e.message);
    }
  }

  // ── AI-2: Refund if result is empty/unusable ──────────────────────────
  let refunded = false;
  if (customerId && env.DB && creditsUsed > 0 && wasDeducted && deductTxnId && isEmptyResult(type, result)) {
    try {
      await refundD1Credits(env.DB, customerId, creditsUsed, deductTxnId);
      creditsRemaining = (creditsRemaining ?? 0) + creditsUsed;
      refunded = true;
    } catch (e) {
      console.error("[analyze] AI-2 refund failed:", e.message);
    }
  }

  return json({
    ...result,
    _credits_used:      refunded ? 0 : creditsUsed,
    _credits_remaining: creditsRemaining,
    ...(refunded && { _refunded: true }),
  });
}
