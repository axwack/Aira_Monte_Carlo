/**
 * @jest-environment node
 */
/*
 * Signed College access links: only a link signed by the private key, for the
 * right feature and not expired, passes the Cloudflare check.
 */
import { generateKeyPairSync, sign, webcrypto } from "node:crypto";

// Jest's sandbox has its own globals; use Node's Web Crypto, as Cloudflare provides one.
Object.defineProperty(global, "crypto", { value: webcrypto, configurable: true, writable: true });
if (typeof global.Response === "undefined") {
  global.Response = class { constructor(body) { this.body = body; } async json() { return JSON.parse(this.body); } };
}
import { verifyAccessToken, ACCESS_PUBLIC_KEY } from "../../functions/_shared/accessKey.js";
import { onRequestGet } from "../../functions/api/access.js";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const pub = publicKey.export({ format: "jwk" }).x;
const link = (payload, key = privateKey) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(null, Buffer.from(body), key).toString("base64url")}`;
};
const NOW = 1_800_000_000;

test("a link signed with the key passes until it expires", async () => {
  const t = link({ f: "college", exp: NOW + 60 });
  expect(await verifyAccessToken(t, "college", NOW, pub)).toEqual({ ok: true, exp: NOW + 60 });
  expect((await verifyAccessToken(t, "college", NOW + 61, pub)).ok).toBe(false);
});

test("forged, edited or wrong-feature links fail", async () => {
  const other = generateKeyPairSync("ed25519").privateKey;
  expect((await verifyAccessToken(link({ f: "college", exp: NOW + 60 }, other), "college", NOW, pub)).ok).toBe(false);
  const [, sig] = link({ f: "college", exp: NOW + 60 }).split(".");
  const longer = Buffer.from(JSON.stringify({ f: "college", exp: NOW + 9e9 })).toString("base64url");
  expect((await verifyAccessToken(`${longer}.${sig}`, "college", NOW, pub)).ok).toBe(false);
  expect((await verifyAccessToken(link({ f: "report", exp: NOW + 60 }), "college", NOW, pub)).ok).toBe(false);
  expect((await verifyAccessToken("garbage", "college", NOW, pub)).ok).toBe(false);
});

test("the endpoint uses the shipped public key and rejects a link it did not sign", async () => {
  expect(ACCESS_PUBLIC_KEY).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const res = await onRequestGet({ request: { url: `https://x/api/access?feature=college&token=${link({ f: "college", exp: 9e9 })}` } });
  expect(await res.json()).toEqual({ ok: false, until: null });
});
