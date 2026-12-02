/**
 * GET /api/access?feature=college[&token=<signed link token>]
 * Header (optional): Authorization: Bearer <jwt>
 *
 * Answers whether this visitor may use a paid feature. Two ways in:
 *   1. A signed access link (the owner's own links, checked by signature).
 *   2. A College Pass purchase: the JWT's customer has a 'college_purchase' row
 *      under PASS_DAYS old, with no 'college_revoke' (refund) after it, and the
 *      account is not locked by a chargeback.
 * The check runs here on Cloudflare; `until` is computed here, never by the page.
 */
import { json, handleOptions, verifyJWT } from "../_shared/jwt.js";
import { verifyAccessToken } from "../_shared/accessKey.js";
import { canonicalCustomerId } from "../_shared/customers.js";

export const PASS_DAYS = 365;

export function onRequestOptions() {
  return handleOptions();
}

/** { ok, exp } for a College Pass bought by `customerId`, as of `nowSec`. */
export async function collegePass(db, customerId, nowSec = Math.floor(Date.now() / 1000)) {
  const cust = await db.prepare("SELECT status FROM customers WHERE stripe_customer_id = ?").bind(customerId).first();
  if (!cust || cust.status === "disputed") return { ok: false };
  const buy = await db.prepare(`
    SELECT created_at FROM credit_transactions
    WHERE customer_id = ? AND type = 'college_purchase'
    ORDER BY created_at DESC LIMIT 1
  `).bind(customerId).first();
  if (!buy?.created_at) return { ok: false };
  const revoked = await db.prepare(`
    SELECT id FROM credit_transactions
    WHERE customer_id = ? AND type = 'college_revoke' AND created_at >= ? LIMIT 1
  `).bind(customerId, buy.created_at).first();
  const exp = buy.created_at + PASS_DAYS * 86400;
  return !revoked && exp > nowSec ? { ok: true, exp } : { ok: false };
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const feature = url.searchParams.get("feature") || "";
  let { ok, exp } = await verifyAccessToken(url.searchParams.get("token"), feature);

  const auth = request.headers?.get("Authorization") || "";
  if (!ok && feature === "college" && auth.startsWith("Bearer ") && env?.JWT_SECRET && env?.DB) {
    try {
      const payload = await verifyJWT(auth.slice(7), env.JWT_SECRET);
      const customerId = await canonicalCustomerId(env.DB, payload.customerId);
      ({ ok, exp } = await collegePass(env.DB, customerId));
    } catch {
      ok = false;   // bad or expired JWT, or DB error: locked, never open
    }
  }
  return json({ ok, until: ok ? new Date(exp * 1000).toISOString() : null });
}
