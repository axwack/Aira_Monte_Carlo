/**
 * The money path end to end: real handlers, real schema.sql on in-memory SQLite, fake
 * Stripe. Each test is a way a buyer lost money, or a stranger gained an account.
 */
import { createHmac, webcrypto } from "node:crypto";
import { TextEncoder as NodeTextEncoder } from "node:util";
import fs from "fs";
import path from "path";
import { onRequestPost as webhook } from "../../functions/api/webhook.js";
import { onRequestPost as verify } from "../../functions/api/verify-session.js";
import { onRequestPost as checkout } from "../../functions/api/checkout.js";
import { onRequestPost as admin } from "../../functions/api/admin.js";
import { onRequestPost as analyze } from "../../functions/api/analyze.js";
import { onRequestGet as reportStatus } from "../../functions/api/report-unlock.js";
import { collegePass, PASS_DAYS } from "../../functions/api/access.js";
import { mintCustomerJWT } from "../../functions/_shared/jwt.js";

if (typeof global.TextEncoder === "undefined") global.TextEncoder = NodeTextEncoder;
Object.defineProperty(global, "crypto", { value: webcrypto, configurable: true, writable: true });
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const SCHEMA = fs.readFileSync(path.join(__dirname, "../../db/schema.sql"), "utf8");

function d1() {
  const raw = new DatabaseSync(":memory:");
  raw.exec(SCHEMA);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (list) => {
      raw.exec("BEGIN");
      try { const out = []; for (const s of list) out.push(await s.run()); raw.exec("COMMIT"); return out; }
      catch (e) { raw.exec("ROLLBACK"); throw e; }
    },
  };
}

let env, sessions, stripeDown, sent;
beforeEach(() => {
  env = { DB: d1(), STRIPE_SECRET_KEY: "sk", STRIPE_WEBHOOK_SECRET: "wh", JWT_SECRET: "s".repeat(32), ADMIN_SECRET: "adm", STRIPE_PRICE_STARTER: "price_1", GEMINI_API_KEY: "g" };
  sessions = {}; stripeDown = false; sent = null;
  for (const m of ["log", "error", "warn"]) jest.spyOn(console, m).mockImplementation(() => {});
  global.fetch = jest.fn(async (url, init) => {
    const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (stripeDown) return reply({ error: { message: "down" } }, 500);
    if (init?.method === "POST") { sent = new URLSearchParams(String(init.body)); return reply({ id: "cs_new", url: "https://stripe/pay" }); }
    const pi = /payment_intent=([^&]+)/.exec(String(url))?.[1];
    if (pi) return reply({ data: Object.values(sessions).filter((s) => s.payment_intent === pi) });
    return reply(sessions[String(url).split("/").pop()]);
  });
});
afterEach(() => { jest.restoreAllMocks(); delete global.fetch; });

const post = (body, headers = {}) => new Request("https://x/api/z", { method: "POST", body: JSON.stringify(body), headers });
const deliver = (event) => {
  const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", "wh").update(`${t}.${raw}`).digest("hex");
  return webhook({ env, request: new Request("https://x/api/webhook", { method: "POST", body: raw, headers: { "Stripe-Signature": `t=${t},v1=${sig}` } }) });
};
const buy = (id, customer, email, packId, accountId) => {
  sessions[id] = { id, customer, payment_status: "paid", payment_intent: `pi_${id}`, customer_details: { email }, metadata: { packId, ...(accountId ? { accountId } : {}) } };
  return deliver({ id: `evt_${id}`, type: "checkout.session.completed", data: { object: { id } } });
};
const refund = (id, customer, cents) => deliver({ id: `evt_r_${id}`, type: "charge.refunded", data: { object: { customer, payment_intent: `pi_${id}`, amount_refunded: cents }, previous_attributes: { amount_refunded: 0 } } });
const nonceFor = (id) => env.DB.raw.prepare("INSERT INTO pending_checkouts (nonce, session_id, expires_at) VALUES (?, ?, unixepoch() + 600)").run(`n_${id}`, id);
const claim = (id) => verify({ env, request: post({ sessionId: id, nonce: `n_${id}` }) });
const credits = (id) => env.DB.raw.prepare("SELECT credits FROM customers WHERE stripe_customer_id = ?").get(id)?.credits;
const report = async (id) => (await reportStatus({ env, request: new Request("https://x", { headers: { Authorization: `Bearer ${await mintCustomerJWT(id, env.JWT_SECRET)}` } }) })).json();

test("typing someone else's email at checkout does not open their account", async () => {
  await buy("v", "cus_V", "victim@x.com", "pro");
  await buy("a", "cus_A", "Victim@x.com", "starter");
  nonceFor("a");
  const body = await (await claim("a")).json();
  expect(body).toMatchObject({ customerId: "cus_A", credits: 5000 });
  expect(credits("cus_V")).toBe(15000);
});

test("a signed-in repeat buyer keeps one account, whatever email they type", async () => {
  await buy("1", "cus_V", "me@x.com", "starter");
  const jwt = await mintCustomerJWT("cus_V", env.JWT_SECRET);
  const res = await checkout({ env, request: post({ packId: "starter" }, { Authorization: `Bearer ${jwt}` }) });
  expect(res.status).toBe(200);
  expect(sent.get("metadata[accountId]")).toBe("cus_V");
  await buy("2", "cus_NEW", "other@x.com", "starter", "cus_V");
  expect(credits("cus_V")).toBe(10000);
  expect(credits("cus_NEW")).toBeUndefined();
});

test("refunding the report closes it and leaves credits alone; buying again reopens it", async () => {
  await buy("c", "cus_A", "a@x.com", "starter");
  await buy("r", "cus_A", "a@x.com", "report");
  expect((await report("cus_A")).unlocked).toBe(true);
  await refund("r", "cus_A", 900);
  expect(credits("cus_A")).toBe(5000);
  expect((await report("cus_A")).unlocked).toBe(false);
  await buy("r2", "cus_A", "a@x.com", "report");
  expect((await report("cus_A")).unlocked).toBe(true);
});

test("a credit pack refund still takes the credits; a chargeback closes the report", async () => {
  await buy("c", "cus_A", "a@x.com", "starter");
  await buy("r", "cus_A", "a@x.com", "report");
  await refund("c", "cus_A", 500);
  expect(credits("cus_A")).toBe(0);
  expect((await report("cus_A")).unlocked).toBe(true);
  env.DB.raw.exec("UPDATE customers SET status = 'disputed'");
  expect((await report("cus_A")).unlocked).toBe(false);
});

test("a worker that dies before the grant leaves the retry able to do it, once", async () => {
  const batch = env.DB.batch;
  env.DB.batch = async () => { throw new Error("worker killed"); };
  expect((await buy("k", "cus_K", "k@x.com", "starter")).status).toBe(500);
  env.DB.batch = batch;
  await buy("k", "cus_K", "k@x.com", "starter");
  await buy("k", "cus_K", "k@x.com", "starter");
  expect(credits("cus_K")).toBe(5000);
});

test("two deliveries racing grant once", async () => {
  await Promise.all([buy("k", "cus_K", "k@x.com", "starter"), buy("k", "cus_K", "k@x.com", "starter")]);
  expect(credits("cus_K")).toBe(5000);
});

test("a Stripe outage does not burn the buyer's one-time link", async () => {
  await buy("s", "cus_S", "s@x.com", "starter");
  nonceFor("s");
  stripeDown = true;
  expect((await claim("s")).status).toBe(502);
  stripeDown = false;
  expect((await claim("s")).status).toBe(200);
  expect((await claim("s")).status).toBe(401);   // still single use
});

test("the payment page expires before the return link, and no link means no payment", async () => {
  await checkout({ env, request: post({ packId: "starter" }) });
  const link = env.DB.raw.prepare("SELECT expires_at FROM pending_checkouts").get().expires_at;
  expect(Number(sent.get("expires_at"))).toBeLessThan(link);
  env.DB.raw.exec("DROP TABLE pending_checkouts");
  const res = await checkout({ env, request: post({ packId: "starter" }) });
  expect(res.status).toBe(503);
  expect((await res.json()).url).toBeUndefined();
});

test("admin grants reach a real customer by email, in any letter case", async () => {
  await buy("c", "cus_A", "ann@x.com", "starter");
  const call = async (action) => (await admin({ env, request: post({ action, email: "Ann@X.com", credits: 100 }, { Authorization: "Bearer adm" }) })).json();
  expect(await call("grant-credits")).toMatchObject({ ok: true, customerId: "cus_A", newBalance: 5100 });
  expect(await call("grant-report")).toMatchObject({ ok: true, customerId: "cus_A" });
});

test("an AI call is handed to waitUntil, so a closed tab still settles its credits", async () => {
  const waitUntil = jest.fn();
  await analyze({ env: {}, waitUntil, request: post({ type: "chat", values: {} }) });
  expect(waitUntil).toHaveBeenCalledTimes(1);
});

// A refund used to end every earlier purchase of that product, so a buyer who paid twice by
// accident and got one refund lost the one they still paid for (audit, 2026-12-28).
describe.each([
  ["report", "refund", async () => (await report("cus_A")).unlocked],
  ["college", "college_revoke", async () => (await collegePass(env.DB, "cus_A")).ok],
])("a refund ends only the purchase it paid for: %s", (pack, revokeType, isOpen) => {
  const db = (sql, ...args) => env.DB.raw.prepare(sql).run(...args);
  beforeEach(async () => {
    await buy("cs_1", "cus_A", "a@x.com", pack);
    await buy("cs_2", "cus_A", "a@x.com", pack);
  });

  test.each([["cs_1", "cs_2"], ["cs_2", "cs_1"]])("refund %s: open until %s is refunded too", async (first, second) => {
    await refund(first, "cus_A", 900);
    expect(await isOpen()).toBe(true);
    await refund(second, "cus_A", 900);
    expect(await isOpen()).toBe(false);
  });

  test("two partial refunds of one purchase leave the other open", async () => {
    await refund("cs_1", "cus_A", 300);
    db("DELETE FROM webhook_events");   // a second refund event for the same charge
    await refund("cs_1", "cus_A", 900);
    expect(await isOpen()).toBe(true);
  });

  test("refund rows written before this rule still end the purchases before them, not later ones", async () => {
    db("INSERT INTO credit_transactions (customer_id, type, amount, stripe_session_id) VALUES ('cus_A', ?, 0, 'evt_old')", revokeType);
    expect(await isOpen()).toBe(false);
    await buy("cs_3", "cus_A", "a@x.com", pack);
    expect(await isOpen()).toBe(true);
  });
});

test("refunding a renewed College Pass falls back to the older pass and its own end date", async () => {
  const bought = Math.floor(Date.now() / 1000) - 300 * 86400;
  await buy("cs_1", "cus_A", "a@x.com", "college");
  env.DB.raw.prepare("UPDATE credit_transactions SET created_at = ?").run(bought);
  await buy("cs_2", "cus_A", "a@x.com", "college");
  await refund("cs_2", "cus_A", 2900);
  expect(await collegePass(env.DB, "cus_A")).toEqual({ ok: true, exp: bought + PASS_DAYS * 86400 });
});

test("support can grant the report again after a refund, but not twice", async () => {
  await buy("cs_1", "cus_A", "a@x.com", "report");
  await refund("cs_1", "cus_A", 900);
  const grant = async () => (await admin({ env, request: post({ action: "grant-report", customerId: "cus_A" }, { Authorization: "Bearer adm" }) })).json();
  expect(await grant()).toMatchObject({ ok: true, granted: true });
  expect((await report("cus_A")).unlocked).toBe(true);
  expect(await grant()).toMatchObject({ alreadyGranted: true });
});

test("a buyer who returns before the webhook still gets a working recovery link", async () => {
  sessions.early = { id: "early", customer: "cus_E", payment_status: "paid", metadata: { packId: "starter" } };
  nonceFor("early");
  const body = await (await claim("early")).json();
  expect(body.restoreUrl).toMatch(/\?restore=[0-9a-f]{64}$/);
  await buy("early", "cus_E", "e@x.com", "starter");   // the webhook arrives late and still credits in full
  expect(credits("cus_E")).toBe(5000);
});

describe("paid AI calls", () => {
  let prompts;
  const ask = async (body) => {
    await buy("c", "cus_A", "a@x.com", "starter");
    prompts = [];
    global.fetch = jest.fn(async (url, init) => {
      prompts.push(JSON.parse(init.body));
      const data = { candidates: [{ content: { parts: [{ text: "ok", functionCall: { args: { score: 80, summary: "ok" } } }] } }], usageMetadata: { totalTokenCount: 1000 } };
      return { ok: true, status: 200, json: async () => data };
    });
    const jwt = await mintCustomerJWT("cus_A", env.JWT_SECRET);
    return analyze({ env, request: post({ values: { accounts: [] }, ...body }, { Authorization: `Bearer ${jwt}` }) });
  };

  test("chat sends at most 2,000 characters of question and the last four exchanges", async () => {
    const history = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `${i} `.padEnd(9000, "x") }));
    expect((await ask({ type: "chat", question: "q".repeat(50_000), history })).status).toBe(200);
    const texts = prompts[0].contents.map((c) => c.parts[0].text);
    expect(texts).toHaveLength(9);
    expect(texts[0]).toMatch(/^32 /);
    expect(Math.max(...texts.map((t) => t.length))).toBe(3000);
    expect(texts[8]).toHaveLength(2000);
  });

  test("an oversized plan is refused before Gemini is called, and costs nothing", async () => {
    const res = await ask({ type: "narrative", values: { accounts: [{ name: "n".repeat(100_000), category: "roth", balance: 1 }] } });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/too long/);
    expect(prompts).toHaveLength(0);
    expect(credits("cus_A")).toBe(5000);
  });

  test.each(["actionplan", "health", "narrative", "roth", "withdrawal", "chat", "timesensitive"])(
    "a very large plan is not refused by the size limit: %s", async (type) => {
      const accounts = Array.from({ length: 40 }, (_, i) => ({ name: `Account ${i} `.padEnd(60, "n"), category: "taxable", balance: 1_234_567 }));
      const cards = Array.from({ length: 40 }, (_, i) => ({ id: `card-${i}`, priority: "red", category: "Tax", action: "a".repeat(200) }));
      const history = Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(3000) }));
      await ask({ type, values: { accounts, currentAge: 60, retireAge: 65, endAge: 95, sp: 90_000 }, cards, history, question: "q".repeat(2000) });
      expect(prompts.length).toBeGreaterThan(0);
    });

  test("a structured call reaches Gemini once, without the setting it rejects", async () => {
    await ask({ type: "health" });
    expect(prompts).toHaveLength(1);
    expect(prompts[0].generationConfig).toEqual({ maxOutputTokens: 512 });
  });
});
