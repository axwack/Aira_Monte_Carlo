/**
 * The Action Plan withdrawal-rate cards must quote the same figure as the
 * header strip. They used to divide retirement spending by TODAY's portfolio,
 * so a 3.3% plan showed "Withdrawal rate dangerously high — 10.4%".
 */
import { renderToStaticMarkup } from "react-dom/server";
import { ActionPlanTab, computeInitialWR } from "./App";
import { evaluateRules } from "./engine/rulesEngine.js";

const plan = {
  currentAge: 50, retireAge: 62, endAge: 90, port: 1_400_000, contrib: 30_000, inf: 2.5,
  sp: 145_000, ssAge: 67, ssb: 36_000, preRetireEq: 91, stateOfResidence: "FL", filingStatus: "mfj",
  accounts: [
    { id: "1", category: "pretax", name: "401k", balance: 900_000 },
    { id: "2", category: "roth", name: "Roth", balance: 200_000 },
    { id: "3", category: "taxable", name: "Brokerage", balance: 300_000 },
  ],
};
const mc = { rate: 0.965, pcts: [] };
const html = (params) => renderToStaticMarkup(<ActionPlanTab params={params} mc={mc} assumptions={{}} />);
const reason = (params) => evaluateRules({
  params, mc, assumptions: {}, currentYear: 2026, wrPct: computeInitialWR(params).steadyWRpct,
}).find((c) => c.id.startsWith("swr-"))?.reason;

test("a plan whose retirement-date rate is under 3.5% is not flagged dangerous", () => {
  const wr = computeInitialWR(plan).steadyWRpct;
  expect(wr).toBeLessThan(3.5);
  const out = html(plan);
  expect(out).not.toContain("Withdrawal rate dangerously high");
  expect(out).toContain("Withdrawal rate conservative");
  expect(reason(plan)).toBe(`${wr.toFixed(1)}% at retirement — strong margin of safety`);
});

test("a rate above 5% at retirement is still flagged, with the header's figure", () => {
  const heavy = { ...plan, sp: 300_000 };
  expect(html(heavy)).toContain("Withdrawal rate dangerously high");
  expect(reason(heavy)).toBe(`${computeInitialWR(heavy).steadyWRpct.toFixed(1)}% at retirement — safe benchmark is 4%`);
});
