/**
 * Spending, guardrails, rent, carve-outs and Social Security are entered in today's
 * dollars. Every engine must raise them to the year they are paid.
 */
import { runMC, simulateDeterministicWithStrategy, computeInitialWR } from "./App";
import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";
import { computeHouseholdSS } from "./engine/buildRothExplorer.js";

const plan = (over = {}) => ({
  currentAge: 45, retireAge: 60, endAge: 90, dob: "1981-03-01", inf: 2.5, sp: 80000, gkFloor: 52000, gkCeiling: 108000,
  ssAge: 67, ssb: 30000, ssCola: 2.4, tax: true, smile: false, filingStatus: "mfj", stateOfResidence: "PA",
  preRetireEq: 91, postRetireEq: 70, withdrawalStrategy: "gk", port: 900000,
  accounts: [{ id: "a", category: "pretax", name: "k", balance: 900000 }], ...over,
});
const F = Math.pow(1.025, 15);

test("the schedule and the waterfall both start at inflated spending", () => {
  const p = plan();
  const det = simulateDeterministicWithStrategy(p, 2.5, "gk").schedule[0];
  const wf = buildWithdrawalWaterfall(p).smart.rows[0];
  expect(det.spending).toBeCloseTo(80000 * F, -1);
  expect(wf.spending).toBeCloseTo(80000 * F, -1);
  expect(det.gkFloor).toBeCloseTo(52000 * F, -1);
});

test("rent is raised to the retirement year in the schedule", () => {
  const row = simulateDeterministicWithStrategy(plan({ housingType: "rent", annualRent: 24000 }), 2.5, "gk").schedule[0];
  expect(row.housingCost).toBeCloseTo(24000 * F, -1);
});

test("inflation before retirement lowers the odds", () => {
  const rate = (inf) => runMC(plan({ sp: 120000, inf, withdrawalStrategy: "bengen", ssb: 0 }), 90, 300, 7, true).rate;
  expect(rate(4)).toBeLessThan(rate(0));
});

test("Social Security grows by COLA from today, for both spouses", () => {
  const c = (n) => Math.pow(1.024, n);
  expect(computeHouseholdSS(plan(), 66)).toBe(0);
  expect(computeHouseholdSS(plan(), 67)).toBe(Math.round(30000 * c(22)));
  // Already claiming: the figure entered is this year's check.
  expect(computeHouseholdSS(plan({ currentAge: 70 }), 70)).toBe(30000);
  const couple = plan({ ssPia: 30000, spouse: { enabled: true, ssb: 20000, ssPia: 20000, ssAge: 67 } });
  expect(computeHouseholdSS(couple, 70)).toBe(Math.round(50000 * c(25)));
});

test("a survivor keeps the larger check, in the same dollars", () => {
  const p = plan({ spouse: { enabled: true, ssb: 40000, ssPia: 40000, ssAge: 67, deathAge: 75 }, ssPia: 30000 });
  expect(computeHouseholdSS(p, 80)).toBe(Math.round(40000 * Math.pow(1.024, 35)));
});

test("already retired: nothing is inflated twice", () => {
  const p = plan({ currentAge: 65, retireAge: 60, dob: "1961-03-01" });
  expect(simulateDeterministicWithStrategy(p, 2.5, "gk").schedule[0].spending).toBe(80000);
});

test("the draw-rate card compares today's dollars with today's dollars", () => {
  const wr = computeInitialWR(plan({ ssAge: 60, ssCola: 2.5 }));
  expect(wr.ssAtRetire).toBeCloseTo(30000, 0);
  expect(wr.steadyDraw).toBeCloseTo(50000, 0);
});

test("each guardrail cut is counted once", () => {
  const g = runMC(plan({ currentAge: 60, port: 700000, sp: 45000, gkFloor: 20000, accounts: [{ id: "a", category: "pretax", name: "k", balance: 700000 }] }), 90, 200, 43, true).gkStats;
  expect(g.cuts).toBeGreaterThan(0);
  expect(g.cuts).toBe(g.cutCounts.reduce((a, b) => a + b, 0));
});
