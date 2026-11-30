/**
 * GET /api/access?feature=college&token=<signed link token>
 * Answers whether a signed access link is valid. The check runs here on
 * Cloudflare, so editing the page can't make a forged or expired link pass.
 * (Paid College Pass purchases will be checked here too when they go on sale.)
 */
import { json, handleOptions } from "../_shared/jwt.js";
import { verifyAccessToken } from "../_shared/accessKey.js";

export function onRequestOptions() {
  return handleOptions();
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const feature = url.searchParams.get("feature") || "";
  const { ok, exp } = await verifyAccessToken(url.searchParams.get("token"), feature);
  return json({ ok, until: ok ? new Date(exp * 1000).toISOString() : null });
}
