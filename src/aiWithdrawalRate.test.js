/**
 * AI prompts must quote the header strip's withdrawal rate, not sp / today's
 * portfolio. Runs the real client call, then feeds what it posted to the real
 * Cloudflare Function and reads the prompt that would reach Gemini.
 */
import {
  analyzeRetirementHealth, generateNarrativeSummary, suggestWithdrawalOptimization, runAIActionPlan,
} from "./ai/ai-analysis.js";
import { computeInitialWR } from "./App";
import { onRequestPost } from "../functions/api/analyze.js";

const plan = {
  currentAge: 50, retireAge: 62, endAge: 90, port: 1_400_000, contrib: 30_000, inf: 2.5,
  sp: 145_000, ssAge: 62, ssb: 36_000, preRetireEq: 91, stateOfResidence: "FL", filingStatus: "mfj",
  accounts: [{ category: "pretax", name: "401k", balance: 1_400_000 }],
};
const mc = { rate: 0.965, N: 1000, term: { p10: 1, p50: 2, p90: 3 } };
const wr = computeInitialWR(plan).steadyWRpct;
const calls = [
  ["health", () => analyzeRetirementHealth, 1],
  ["narrative", () => generateNarrativeSummary, 2],
  ["withdrawal", () => suggestWithdrawalOptimization, 1],
  ["actionplan", () => runAIActionPlan, 1],
];
const reply = (body) => ({ ok: true, status: 200, json: async () => body });

// The fixture only means something if the two formulas disagree about the 5% line.
test("fixture: header rate is under 5% while sp / port is far above it", () => {
  expect(wr).toBeLessThan(5);
  expect(plan.sp / plan.port).toBeGreaterThan(0.1);
});

afterEach(() => { delete global.fetch; localStorage.clear(); });

describe.each(calls)("%s", (type, fn, digits) => {
  const expected = `SWR: ${wr.toFixed(digits)}%`;

  test("own-key prompt quotes the header rate", async () => {
    global.fetch = jest.fn(async () => reply({}));
    await Promise.resolve(fn()({ ...plan, geminiApiKey: "k" }, mc, [])).catch(() => {});
    expect(global.fetch.mock.calls[0][1].body).toContain(expected);
  });

  test("proxy prompt quotes the header rate", async () => {
    localStorage.setItem("airaJWT.v1", "t");
    global.fetch = jest.fn(async () => reply({ cards: [], text: "" }));
    await fn()(plan, mc, []);
    const posted = JSON.parse(global.fetch.mock.calls.find(([url]) => url === "/api/analyze")[1].body);

    global.fetch = jest.fn(async () => reply({ candidates: [] }));
    await onRequestPost({
      request: new Request("https://x/api/analyze", { method: "POST", body: JSON.stringify({ ...posted, apiKey: "k" }) }),
      env: {},
    });
    expect(global.fetch.mock.calls[0][1].body).toContain(expected);
  });
});

test("rules fallback does not flag a rate the header shows under 5%", async () => {
  const flagged = async (p) => (await analyzeRetirementHealth(p, mc)).flags.some((f) => f.startsWith("Withdrawal rate"));
  expect(await flagged(plan)).toBe(false);
  expect(await flagged({ ...plan, sp: 300_000 })).toBe(true);
});
