/*
 * College Pass: the webhook grants it once per payment, /api/access opens it for
 * 365 days from purchase, and a refund or chargeback closes it. Fake D1 + stubbed
 * Stripe fetch; no network.
 */
import { createHmac, webcrypto } from "node:crypto";
import { TextEncoder as NodeTextEncoder } from "node:util";
import { onRequestPost as webhook } from "../../functions/api/webhook.js";
import { onRequestGet as access, collegePass, PASS_DAYS } from "../../functions/api/access.js";
import { mintCustomerJWT } from "../../functions/_shared/jwt.js";

if (typeof global.TextEncoder === "undefined") global.TextEncoder = NodeTextEncoder;
Object.defineProperty(global, "crypto", { value: webcrypto, configurable: true, writable: true });

/** Fake D1: records every statement with its binds; `rules` pick results by SQL substring. */
function fakeDb(rules = {}) {
  const log = [];
  const pick = (sql) => Object.entries(rules).find(([k]) => sql.includes(k))?.[1];
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    run:   async () => { log.push({ sql, args }); return { meta: { changes: 1 } }; },
    first: async () => { log.push({ sql, args }); return pick(sql) ?? null; },
  });
  return {
    log,
    batch: async (stmts) => { stmts.forEach((s) => log.push({ sql: s.sql, args: s.args })); return []; },
    prepare: (sql) => stmt(sql),
  };
}

const WH = "whsec_test";
function signed(event) {
  const raw = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", WH).update(`${t}.${raw}`).digest("hex");
  return new Request("https://x/api/webhook", { method: "POST", headers: { "Stripe-Signature": `t=${t},v1=${sig}` }, body: raw });
}
const stripeReturns = (body) => { global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => body })); };
afterEach(() => { delete global.fetch; });

const NOW = 1_900_000_000;
const DAY = 86400;

describe("webhook", () => {
  const paid = { id: "cs_1", payment_status: "paid", customer: "cus_1", customer_details: { email: "a@b.c" }, metadata: { packId: "college" } };
  const event = { id: "evt_c1", type: "checkout.session.completed", data: { object: { id: "cs_1" } } };

  test("a paid College checkout writes one college_purchase row and no credits", async () => {
    stripeReturns(paid);
    const db = fakeDb();
    const res = await webhook({ request: signed(event), env: { STRIPE_WEBHOOK_SECRET: WH, STRIPE_SECRET_KEY: "sk", DB: db } });
    expect(res.status).toBe(200);
    const grant = db.log.find((s) => s.sql.includes("INSERT INTO credit_transactions"));
    expect(grant.args).toEqual(["cus_1", "college_purchase", "cs_1"]);
    expect(db.log.some((s) => /credits\s*=\s*credits\s*\+/.test(s.sql))).toBe(false);
  });

  test("the same checkout delivered twice grants once", async () => {
    stripeReturns(paid);
    const db = fakeDb({ "WHERE stripe_session_id = ? AND type = ?": { id: 9 } });
    const res = await webhook({ request: signed(event), env: { STRIPE_WEBHOOK_SECRET: WH, STRIPE_SECRET_KEY: "sk", DB: db } });
    expect((await res.json()).note).toBe("college already granted");
    expect(db.log.some((s) => s.sql.includes("INSERT INTO credit_transactions"))).toBe(false);
  });

  test("refunding a College Pass revokes it and leaves the credit balance alone", async () => {
    stripeReturns({ data: [{ metadata: { packId: "college" } }] });
    const db = fakeDb();
    const refund = { id: "evt_r1", type: "charge.refunded", data: { object: { customer: "cus_1", payment_intent: "pi_1", amount_refunded: 2900 }, previous_attributes: { amount_refunded: 0 } } };
    const res = await webhook({ request: signed(refund), env: { STRIPE_WEBHOOK_SECRET: WH, STRIPE_SECRET_KEY: "sk", DB: db } });
    expect(res.status).toBe(200);
    expect(db.log.some((s) => s.sql.includes("'college_revoke'"))).toBe(true);
    expect(db.log.some((s) => s.sql.includes("UPDATE customers") && s.sql.includes("credits - ?"))).toBe(false);
  });
});

describe("/api/access College Pass", () => {
  const db = (bought, { revoked = false, status = "active" } = {}) => fakeDb({
    "SELECT status FROM customers": { status },
    "type = 'college_purchase'": bought == null ? null : { created_at: bought },
    "type = 'college_revoke'": revoked ? { id: 3 } : null,
  });

  test("open for 365 days from purchase, closed after", async () => {
    expect(await collegePass(db(NOW - 10 * DAY), "cus_1", NOW)).toEqual({ ok: true, exp: NOW - 10 * DAY + PASS_DAYS * DAY });
    expect((await collegePass(db(NOW - 366 * DAY), "cus_1", NOW)).ok).toBe(false);
    expect((await collegePass(db(null), "cus_1", NOW)).ok).toBe(false);
  });

  test("a refund after the purchase, or a chargeback, closes it", async () => {
    expect((await collegePass(db(NOW - DAY, { revoked: true }), "cus_1", NOW)).ok).toBe(false);
    expect((await collegePass(db(NOW - DAY, { status: "disputed" }), "cus_1", NOW)).ok).toBe(false);
  });

  test("the endpoint opens with a buyer's JWT and stays shut with a bad one", async () => {
    const env = { JWT_SECRET: "s3cret", DB: db(Math.floor(Date.now() / 1000) - DAY) };
    const jwt = await mintCustomerJWT("cus_1", env.JWT_SECRET);
    const ask = (token) => access({ request: new Request("https://x/api/access?feature=college", { headers: { Authorization: `Bearer ${token}` } }), env });
    const good = await (await ask(jwt)).json();
    expect(good.ok).toBe(true);
    expect(typeof good.until).toBe("string");
    expect(await (await ask("not.a.jwt")).json()).toEqual({ ok: false, until: null });
  });
});
