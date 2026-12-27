import React, { act } from "react";
import { createRoot } from "react-dom/client";
import fs from "fs";
import path from "path";
import { ASK_ENV } from "./App";
import AskPlan from "./ask/AskPlan.jsx";
import { CANNOT, TOOLS, aboutTheSame, applyChanges, checkExplanation, checkRequest, choosePrompt, declined, listAssumptions, runRequest } from "./ask/askPlan.js";
import { NavContext } from "./NavContext";
import { QUESTIONS, TEST_PLAN, samePick } from "./ask/questions.js";

const env = { ...ASK_ENV, simulate: (p, n, seed, s) => ASK_ENV.simulate(p, process.env.WRITE_ASK_ANSWERS ? n : 60, seed, s) };
const RUNS = ["change_plan", "highest_spending", "earliest_retirement", "stress_test", "biggest_risk", "list_assumptions", "current_plan"];

test("all 27 questions: every run completes, says something whole, and passes its own figure check", async () => {
  expect(QUESTIONS).toHaveLength(27);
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

test("what could break my plan: worst test first, and no alarm when nothing moves", async () => {
  const rateOf = (p, shocks) => (shocks ? 0.9 : p.carveouts?.length ? 0.6 : p.endAge === 100 ? 0.8 : 0.95);
  const lasted = (r) => Array.from({ length: 1000 }, (_, i) => i < r * 1000);
  const fake = (f) => ({ ...env, simulate: (p, n, seed, shocks) => ({ rate: f(p, shocks), lastedByPath: lasted(f(p, shocks)), term: { p50: 1 } }) });
  const r = await runRequest("biggest_risk", {}, TEST_PLAN, fake(rateOf));
  expect(r.rows.map(([l]) => l)).toEqual(["Your Plan Today", "Long-Term Care", "Live To 100", "Market Crash"]);
  expect(r.say).toMatch(/^Long-term care does the most damage.*60\.0%.*95\.0%/);
  expect(r.say).not.toMatch(/In every test/);
  expect((await runRequest("biggest_risk", {}, TEST_PLAN, fake(() => 0.95))).say).toMatch(/None of these 3 tests.*In every test/);
  expect((await runRequest("biggest_risk", {}, { ...TEST_PLAN, endAge: 100 }, fake(rateOf))).rows.map(([l]) => l)).not.toContain("Live To 100");
});

test("what are you assuming: blanks are flagged, never shown as zero", () => {
  const value = (p, label) => listAssumptions(p).rows.find(([l]) => l === label)?.[1];
  expect(listAssumptions({ ...TEST_PLAN, spouse: { enabled: true, ssb: 12_000, ssAge: 67 } }).say).toMatch(/None of these key figures is blank/);
  const gaps = { ...TEST_PLAN, ssb: 0, stateOfResidence: "", spouse: { enabled: true, ssb: 0, ssAge: 67 } };
  for (const l of ["Your Social Security", "Spouse's Social Security", "Home State"]) expect([l, value(gaps, l)]).toEqual([l, null]);
  expect(listAssumptions(gaps).say).toMatch(/^3 things are blank: your Social Security, spouse's Social Security, home state\./);
  expect(value({ ...TEST_PLAN, filingStatus: "single" }, "Spouse's Details")).toBeUndefined();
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
  expect(checkExplanation("No retirement age below 60 was tested.", facts)).toBeTruthy();   // "No" as a word is fine
  for (const bad of ["It falls to 75%.", "You would have $900,000.", "You should wait until 62.", "It is guaranteed.", "At 58 it fails.", "Your risk doubles.", "Yes, retiring at 60 lowers success to 79.4%.", "Yes it lasts.", "**Yes** it lasts.", "Based on this run, yes, it lasts.", "No, it falls to 79.4%.", "**No**, it falls to 79.4%.", ""]) expect([bad, checkExplanation(bad, facts)]).toEqual([bad, null]);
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

const quick = { ...env, simulate: () => ({ rate: 0.9, lastedByPath: [], term: { p50: 500_000 } }), lifetimeTax: () => 1000 };

test("no key: starters only, no AI, and old answers are marked when the plan changes", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const fetchSpy = jest.fn(); const realFetch = global.fetch; global.fetch = fetchSpy;
  const host = document.createElement("div"), root = createRoot(host);
  const show = (p) => act(async () => root.render(<AskPlan params={p} env={quick} aiKey={{}} />));
  const press = (q) => act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent.includes(q)).click(); await new Promise((r) => setTimeout(r, 150)); });
  await show(TEST_PLAN);
  expect(host.querySelector("input")).toBeNull();
  expect(host.textContent).not.toMatch(/Gemini|Free Answers|Pass|\bAI\b/);
  await press("What if the market crashes"); await press("What if the market crashes");
  const answers = () => [...host.querySelectorAll("details.ask-turn")].filter((a) => a.textContent.includes("What if the market crashes"));
  expect(answers()).toHaveLength(1);
  answers()[0].querySelectorAll("tr").forEach((tr) => expect(tr.children).toHaveLength(3));   // a full grid, no merged cells
  expect(answers()[0].textContent).not.toMatch(/have changed/);
  await show({ ...TEST_PLAN, sp: 99_000 });
  expect(answers()[0].textContent).toMatch(/have changed since this answer/);
  await press("What are you assuming about me?");
  const turns = [...host.querySelectorAll("details.ask-turn")];
  expect(turns.map((t) => [t.querySelector("summary").textContent, t.open])).toEqual([
    ["What if the market crashes right when I retire?", false], ["What are you assuming about me?", true]]);   // only the newest is open
  expect(new Set(turns.map((t) => t.getAttribute("name")))).toEqual(new Set(["ask-turn"]));   // the browser keeps one open
  expect(fetchSpy).not.toHaveBeenCalled();
  await act(async () => root.unmount());
  global.fetch = realFetch;
}, 20_000);

test("the screen: no key shows the starters and a link; an own key opens the box with no limit, count or pass", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const realFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { tool_calls: [{ function: { name: "stress_test", arguments: '{"event":"crash"}' } }] } }] }) }));
  const host = document.createElement("div"), root = createRoot(host);
  const wait = () => new Promise((r) => setTimeout(r, 150));
  const show = (aiKey) => act(async () => root.render(<NavContext.Provider value={() => {}}><AskPlan params={TEST_PLAN} env={quick} aiKey={aiKey} /></NavContext.Provider>));
  await show({});
  expect(host.querySelector("input")).toBeNull();
  expect(host.textContent).toContain("Add An AI Key");
  await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "What are you assuming about me?").click(); await wait(); });
  expect(host.textContent).toContain("Not Entered");
  expect(global.fetch).not.toHaveBeenCalled();

  await show({ geminiApiKey: `sk-${"a1".repeat(16)}` });
  const type = async (text) => {
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(host.querySelector("input"), text); host.querySelector("input").dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { host.querySelector("form").requestSubmit(); await wait(); });
  };
  for (let i = 0; i < 6; i++) await type(`Crash ${i}?`);               // the old limit was five
  expect(host.textContent).toContain("Crash 5?");
  expect(host.textContent).toContain("Stocks fall 40%");
  expect(host.querySelector("input")).not.toBeNull();
  expect(host.textContent).not.toMatch(/preview|Free Answers|Ask Your Plan Pass|\$29|counted/i);

  // The free questions stay within reach after the first answer, folded so they don't push it away.
  const more = host.querySelector("details.ask-more");
  expect([more.open, more.querySelectorAll(".ask-q").length]).toEqual([false, 5]);

  // A failed question stays only until the next result, and the AI never hears about it.
  const works = global.fetch, asked = () => [...host.querySelectorAll("details.ask-turn h4")].map((h) => h.textContent).slice(-2);
  global.fetch = jest.fn(async () => ({ ok: false, status: 402, json: async () => ({ error: { message: "Provider returned error" } }) }));
  await type("Broken one?");
  expect(host.textContent).toContain("That didn't work.");
  await type("Broken two?");
  expect(asked()).toEqual(["Crash 5?", "Broken two?"]);
  works.mockClear(); global.fetch = works;
  await type("Works now?");
  expect(asked()).toEqual(["Crash 5?", "Works now?"]);
  expect(host.textContent).not.toContain("That didn't work.");
  expect(works.mock.calls.length).toBeGreaterThan(0);
  expect(JSON.stringify(works.mock.calls)).not.toContain("Broken");
  await act(async () => root.unmount());
  global.fetch = realFetch;
  expect(CANNOT).toMatch(/won't guess/);
}, 20_000);
