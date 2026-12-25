import React, { act } from "react";
import { createRoot } from "react-dom/client";
import fs from "fs";
import path from "path";
import { ASK_ENV } from "./App";
import AskPlan, { FREE_ANSWERS } from "./ask/AskPlan.jsx";
import { CANNOT, TOOLS, aboutTheSame, applyChanges, checkExplanation, checkRequest, choosePrompt, declined, runRequest } from "./ask/askPlan.js";
import { QUESTIONS, TEST_PLAN, samePick } from "./ask/questions.js";

const env = { ...ASK_ENV, simulate: (p, n, seed, s) => ASK_ENV.simulate(p, process.env.WRITE_ASK_ANSWERS ? n : 60, seed, s) };
const RUNS = ["change_plan", "highest_spending", "earliest_retirement", "stress_test", "current_plan"];

test("all 25 questions: every run completes, says something whole, and passes its own figure check", async () => {
  expect(QUESTIONS).toHaveLength(25);
  const out = [];
  for (const [i, { q, after, want }] of QUESTIONS.entries()) {
    expect([q, TOOLS.some((t) => t.name === want.name)]).toEqual([q, true]);
    if (!RUNS.includes(want.name)) { out.push({ n: i + 1, q, after, want }); continue; }
    expect([q, checkRequest(want.name, want.args, TEST_PLAN)]).toEqual([q, null]);
    const r = await runRequest(want.name, want.args, TEST_PLAN, env);
    expect([q, /undefined|NaN|Infinity|null/.test(r.facts)]).toEqual([q, false]);
    expect([q, checkExplanation(r.say, r.facts)]).toEqual([q, r.say]);
    out.push({ n: i + 1, q, want, result: r });
  }
  // WRITE_ASK_ANSWERS=1 saves full-strength answers for review and for scripts/ask-eval.mjs.
  if (process.env.WRITE_ASK_ANSWERS) fs.writeFileSync(path.join(__dirname, "ask/answers.json"), `${JSON.stringify(out, null, 1)}\n`);
}, 180_000);

describe("requests from the AI are never trusted", () => {
  const no = (name, args, plan = {}) => checkRequest(name, args, { ...TEST_PLAN, ...plan });
  test.each([
    ["unknown run", "delete_plan", {}], ["unknown field", "change_plan", { port: 1 }], ["text for a number", "change_plan", { retireAge: "60" }],
    ["out of range", "change_plan", { stockPercent: 190 }], ["inflation, which the simulator draws from history", "change_plan", { inflationPercent: 4 }], ["age in the past", "change_plan", { retireAge: 50 }], ["nothing to change", "change_plan", {}],
    ["cost in the past", "change_plan", { oneTimeCost: 5000, oneTimeCostAge: TEST_PLAN.currentAge - 1 }], ["cost after the plan ends", "change_plan", { oneTimeCost: 5000, oneTimeCostAge: TEST_PLAN.endAge }], ["cost with no age", "change_plan", { oneTimeCost: 5000 }],
    ["both kinds of spending", "change_plan", { yearlySpending: 50_000, spendingChangePercent: 5 }], ["unknown event", "stress_test", { event: "war" }],
  ])("%s", (_, name, args) => expect(no(name, args)).toBeTruthy());
  test("an imported budget ignores spending changes, so AiRA says so", () => {
    expect(no("change_plan", { yearlySpending: 50_000 }, { spSchedule: [{ year: 2030, amount: 1 }] })).toMatch(/imported year-by-year budget/);
  });
  test("retired, or already claiming", () => {
    expect(no("earliest_retirement", {}, { currentAge: 66 })).toMatch(/already retired/);
    expect(no("change_plan", { socialSecurityAge: 70 }, { currentAge: 68, retireAge: 65 })).toMatch(/already receive/);
  });
});

test("changes reach the simulator in the right direction and leave the plan alone", async () => {
  const before = JSON.stringify(TEST_PLAN);
  const rate = async (args) => { const { plan } = applyChanges(TEST_PLAN, args, ASK_ENV.year); return ASK_ENV.simulate(plan, 400, 43).rate; };
  const base = await rate({});
  expect(await rate({ spendingChangePercent: 25 })).toBeLessThan(base);
  expect(await rate({ retireAge: 58 })).toBeLessThan(base);
  expect(await rate({ oneTimeCost: 300_000, oneTimeCostAge: 65 })).toBeLessThan(base);
  expect(await rate({ oneTimeCost: 300_000, oneTimeCostAge: TEST_PLAN.currentAge + 1 })).toBeLessThan(base);
  expect(await rate({ extraSavingsPerYear: 60_000 })).toBeGreaterThan(base);
  expect(JSON.stringify(TEST_PLAN)).toBe(before);
  const claim = (age, extra) => applyChanges({ ...TEST_PLAN, ...extra }, { socialSecurityAge: age }, ASK_ENV.year);
  expect([claim(70).plan.ssb, claim(62).plan.ssb]).toEqual([37_200, 21_000]);
  expect(claim(70).assumed.join()).not.toMatch(/spouse/);
  expect(claim(70, { spouse: { enabled: true } }).assumed.join()).toMatch(/spouse's stays as entered/);
});

test("a change smaller than the simulation's own noise is never called a rise or a fall", async () => {
  const paths = (lost) => Array.from({ length: 1000 }, (_, i) => !lost.includes(i));
  const first = (n, from = 0) => Array.from({ length: n }, (_, i) => from + i);
  expect(aboutTheSame(paths(first(60)), paths(first(64)))).toBe(true);           // under half a point
  expect(aboutTheSame(paths(first(60)), paths(first(70)))).toBe(false);          // the same markets fail, plus 10 more: real
  expect(aboutTheSame(paths(first(60)), paths(first(70, 500)))).toBe(true);      // different markets fail: could be luck
  let n = 0;
  const near = { ...env, simulate: () => ({ rate: n ? 0.936 : 0.94, lastedByPath: paths(first(n++ ? 64 : 60)), term: { p50: 1 } }) };
  const { say } = await runRequest("change_plan", { stockPercent: 50 }, TEST_PLAN, near);
  expect(say).toMatch(/about the same/);
  expect(say).not.toMatch(/rises|falls/);
  n = 0;
  const poorer = { ...near, simulate: () => ({ ...near.simulate(), term: { p50: n > 1 ? 700_000 : 1_000_000 } }) };
  expect((await runRequest("change_plan", { stockPercent: 40 }, TEST_PLAN, poorer)).say).toMatch(/about the same.*But the typical ending balance falls/);
});

test("a plan that runs longer names both ages and is never called better, worse or the same", async () => {
  for (const [name, args, age] of [["change_plan", { planToAge: 95 }, 95], ["stress_test", { event: "live_to_100" }, 100]]) {
    const { say, assumed } = await runRequest(name, args, TEST_PLAN, env);
    expect(say).toContain(`lasts to age ${age}`);
    expect(say).toContain("lasts to age 90");
    expect(say).not.toMatch(/rises|falls|about the same/);
    expect(assumed.join()).toMatch(/like for like/);
  }
});

test("searches settle at full strength when the quick look is pessimistic", async () => {
  const shy = (limit) => ({ ...env, simulate: (p, paths) => ({ rate: limit(p) - (paths < 3000 ? 0.03 : 0), lastedByPath: [], term: { p50: 1 } }) });
  const early = await runRequest("earliest_retirement", {}, TEST_PLAN, shy((p) => (p.retireAge >= 60 ? 0.86 : 0.7)));
  expect(early.say).toMatch(/is 60\./);
  const spend = await runRequest("highest_spending", {}, TEST_PLAN, shy((p) => 1 - p.sp / 500_000));
  expect(spend.say).toMatch(/\$75,000 a year/);
});

test("declined questions get their own reply, and unknown topics the general one", () => {
  expect(declined("roth_conversion")).toMatch(/Tax Room/);
  expect(declined("investment_pick")).toMatch(/doesn't recommend investments/);
  expect(declined("inflation")).toMatch(/historical years/);
  for (const t of ["other", undefined, "toString"]) expect(declined(t)).toBe(CANNOT);
});

test("explanations with a new figure or an instruction are dropped", () => {
  const facts = "Success Rate: 88.0% today, 79.4% with the change\nRetire at 60 instead of 62\nTypical Ending Balance: $512,300 today";
  expect(checkExplanation("Retiring at 60 lowers success from 88.0% to 79.4%.", facts)).toBeTruthy();
  for (const bad of ["It falls to 75%.", "You would have $900,000.", "You should wait until 62.", "It is guaranteed.", "At 58 it fails.", "Your risk doubles.", ""]) expect([bad, checkExplanation(bad, facts)]).toEqual([bad, null]);
});

test("the AI is told no name, birth date, account or address", () => {
  const p = { ...TEST_PLAN, dob: "1969-03-04", name: "Zed Person", properties: [{ address: "9 Elm" }] };
  const { user } = choosePrompt("Can I retire?", p, []);
  expect(user).not.toMatch(/1969|Zed|Elm|700|pretax/);
});

test("scoring needs the exact run", () => {
  const want = { name: "change_plan", args: { retireAge: 60 } };
  expect(samePick(want, { name: "change_plan", args: { retireAge: 60 } })).toBe(true);
  expect(samePick(want, { name: "change_plan", args: { retireAge: 60, inflationPercent: 3 } })).toBe(false);
  expect(samePick(want, { name: "current_plan", args: {} })).toBe(false);
  expect(samePick({ name: "change_plan", args: { spendingChangePercent: -10 } }, { name: "change_plan", args: { yearlySpending: 59_400 } })).toBe(true);
  expect(samePick({ name: "change_plan", args: { yearlySpending: 59_400 } }, { name: "change_plan", args: { yearlySpending: 59_400, spendingChangePercent: -10 } })).toBe(false);
});

test("the screen: a starter runs without a key, counts once, can be returned, and stops at the limit", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  const quick = { ...env, simulate: () => ({ rate: 0.9, lastedByPath: [], term: { p50: 500_000 } }), lifetimeTax: () => 1000 };
  const host = document.createElement("div"), root = createRoot(host);
  const press = async (label) => act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === label).click(); await new Promise((r) => setTimeout(r, 150)); });
  await act(async () => root.render(<AskPlan params={TEST_PLAN} env={quick} aiKey={{}} />));
  await press("What if the market crashes right when I retire?");
  expect(host.textContent).toContain("Stocks fall 40%");
  expect(host.textContent).toContain(`${FREE_ANSWERS - 1} Of ${FREE_ANSWERS} Free Answers Left`);
  await press("This Looks Wrong");
  expect(host.textContent).toContain(`${FREE_ANSWERS} Of ${FREE_ANSWERS} Free Answers Left`);
  await act(async () => root.unmount());
  localStorage.setItem("aira_ask_preview_v1", JSON.stringify({ month: new Date().toISOString().slice(0, 7), used: FREE_ANSWERS }));
  const root2 = createRoot(host);
  await act(async () => root2.render(<AskPlan params={TEST_PLAN} env={quick} aiKey={{}} />));
  expect(host.textContent).toContain("Ask Your Plan Pass");
  expect(host.querySelector("input")).toBeNull();
  await act(async () => root2.unmount());
  expect(CANNOT).toMatch(/won't guess/);
});
