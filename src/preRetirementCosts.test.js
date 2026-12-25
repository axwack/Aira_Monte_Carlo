import { CURRENT_YEAR, runMC } from "./App";
import { drawFromSavings, preRetirementCost } from "./preRetirementCosts";

const PLAN = {
  currentAge: 50, retireAge: 62, endAge: 85, birthYear: 1976, port: 900_000, sp: 50_000, gkFloor: 40_000, gkCeiling: 62_500,
  ssAge: 67, ssb: 28_000, inf: 2.5, preRetireEq: 80, postRetireEq: 60, withdrawalStrategy: "gk",
  accounts: [
    { id: "1", category: "taxable", balance: 200_000 }, { id: "2", category: "pretax", balance: 500_000 },
    { id: "3", category: "roth", balance: 150_000 }, { id: "4", category: "hsa", balance: 50_000 },
  ],
};
const cost = (amount, extra) => ({ ...PLAN, cashFlowEvents: [{ id: "c", label: "Wedding", year: CURRENT_YEAR + 4, amount, direction: "out", ...extra }] });
const start = (p) => runMC(p, p.endAge, 200, 7, true).pcts[0].p50;
const ORDER = ["cash", "taxable", "pretax", "roth"];

test("a cost before retirement lowers savings in the forecast", () => {
  expect(start(cost(100_000))).toBeLessThan(start(PLAN) - 100_000);
});

test("paid from pay changes nothing, and money coming in is not a cost", () => {
  expect(start(cost(100_000, { paidFrom: "pay" }))).toBe(start(PLAN));
  expect(preRetirementCost([{ year: 2030, amount: 5, direction: "in", inflate: false }], 2030, 2.5, 2026)).toBe(0);
  expect(preRetirementCost(undefined, 2030, 2.5, 2026)).toBe(0);
});

test("draws in order, keeps the taxable gain share, never spends the HSA or goes below zero", () => {
  const b = { pretax: 100, roth: 100, taxable: 100, cash: 60, hsa: 40, taxableBasis: 80 };
  expect(drawFromSavings(b, 70, ORDER)).toEqual({ pretax: 100, roth: 100, taxable: 50, cash: 40, taxableBasis: 40 });
  expect(drawFromSavings(b, 9999, ORDER)).toEqual({ pretax: 0, roth: 0, taxable: 0, cash: 40, taxableBasis: 0 });
  expect(b.taxable).toBe(100);
});

test("a cost larger than savings leaves only the HSA, not a negative balance", () => {
  const end = start(cost(50_000_000));
  expect(end).toBeGreaterThan(0);
  expect(end).toBeLessThan(start(PLAN) / 2);
});
