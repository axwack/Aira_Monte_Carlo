import { computeCashFlowEvents } from "./engine/expenses.js";

/**
 * Planned one-off costs that fall before retirement (owner ruling, 2026-12-24).
 * They come out of savings in the year they happen, after that year's growth and
 * contributions, unless the user marks the cost as paid from their pay.
 * Tax and early-withdrawal penalties on that withdrawal are not modelled.
 * Every pre-retirement projection must use these two functions so they agree.
 */
export function preRetirementCost(events, calYear, infPct, baseYear) {
  const fromSavings = (events || []).filter((e) => e.direction !== "in" && e.paidFrom !== "pay");
  return computeCashFlowEvents(fromSavings, calYear, infPct, baseYear).total;
}

/**
 * Take `cost` from the buckets in the plan's draw order. `hsa` is the part of `cash`
 * that is HSA money: it is never spent here. Buckets stop at 0. Returns new balances.
 */
export function drawFromSavings({ pretax, roth, taxable, cash, taxableBasis, hsa = 0 }, cost, order) {
  const b = { pretax, roth, taxable, cash: Math.max(0, cash - hsa) };
  let left = cost;
  for (const k of order) {
    const take = Math.min(b[k], left);
    b[k] -= take;
    left -= take;
  }
  return { ...b, cash: b.cash + Math.min(hsa, cash), taxableBasis: taxable > 0 ? taxableBasis * (b.taxable / taxable) : taxableBasis };
}
