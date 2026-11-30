/**
 * Signed access links for features that are not on sale yet (College).
 *
 * The owner signs a link on their own machine with a private Ed25519 key
 * (~/.config/aira/college-signing-key.pem, never in the repo). Only the PUBLIC
 * key is here: it can check a signature but cannot make one, so publishing it
 * is safe. A link carries `?access=<payload>.<signature>`; the payload is
 * base64url JSON {f: feature, exp: unix seconds}.
 */
export const ACCESS_PUBLIC_KEY = "xKAYUKkydtOsKPHexs0qHp4ctrmBzTIHFDI-RGXA6ek";

const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** { ok, exp } — ok only for a valid signature, the right feature, and not expired. */
export async function verifyAccessToken(token, feature, nowSec = Math.floor(Date.now() / 1000), publicKey = ACCESS_PUBLIC_KEY) {
  try {
    const [body, sig] = String(token || "").split(".");
    if (!body || !sig) return { ok: false };
    const key = await crypto.subtle.importKey("raw", b64urlBytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    const valid = await crypto.subtle.verify({ name: "Ed25519" }, key, b64urlBytes(sig), new TextEncoder().encode(body));
    if (!valid) return { ok: false };
    const { f, exp } = JSON.parse(new TextDecoder().decode(b64urlBytes(body)));
    if (f !== feature || !(exp > nowSec)) return { ok: false };
    return { ok: true, exp };
  } catch {
    return { ok: false };
  }
}
