// Moved out of App.jsx so the AI context builders can use the header's figure without an import cycle.
import { expectedReturn } from "./expectedReturn.js";
import { computeHouseholdSS } from "./buildRothExplorer.js";
import { mortgageSchedule, mortgageAnnualPayments, computeOtherIncome, computeCashFlowEvents } from "./expenses.js";

const CURRENT_YEAR = new Date().getFullYear();

//#C0043
/*#C0044*/
export function computeInitialWR(p) {
  const currentAge = p.currentAge || 35;
  const retireAge = Math.max(p.retireAge || 65, currentAge);   // already retired: start today, like the engines
  const yrsToRetire = Math.max(0, retireAge - currentAge);
  const eqPct = p.preRetireEq ?? 91;
  const nominalRate = expectedReturn(eqPct) / 100;
  const inflRate = (p.inf ?? 2.5) / 100;
  const accumRate = nominalRate - inflRate;
  const hsaAnnual = p.hsaContrib != null ? p.hsaContrib : (p.hsaMonthly || 0) * 12;
  const annualAdds = (p.contrib || 0) + (p.employerContrib || 0) + hsaAnnual
    + (p.taxableContrib || 0) + (p.rothContrib || 0);
  const growth = (yrs) => Math.pow(1 + accumRate, yrs);
  const projectedPort = (p.port || 0) * growth(yrsToRetire) +
    (yrsToRetire > 0 && accumRate > 0
      ? annualAdds * (growth(yrsToRetire) - 1) / accumRate
      : annualAdds * yrsToRetire);
  //#C0045
  const baseSpend = p.sp || 0;
  // This helper works in today's dollars. Income and the mortgage are what the engines
  // pay in the retirement year, so bring them back to today.
  const toToday = Math.pow(1 + inflRate, yrsToRetire);
  const ssAtRetire = computeHouseholdSS(p, retireAge) / toToday;
  const rentalAtRetire = ((p.ab > 0 ? p.ab : 0) + (p.propIncome || 0)) / toToday;
  const retireCalYear = CURRENT_YEAR + (retireAge - currentAge);
  const otherIncAtRetire = computeOtherIncome(p.otherIncomes, retireCalYear, p).total / toToday;
  const housingType = p.housingType || "own";
  let housingAtRetire = 0;
  if (housingType === "own" && p.mortBalance > 0) {
    const ms = mortgageSchedule(p.mortBalance, p.mortRate ?? 6.5, p.mortStart || "2020-01", p.mortTerm || 30, p.mortExtra || 0);
    housingAtRetire = (mortgageAnnualPayments(ms).get(retireCalYear) || 0) / toToday;
  } else if (housingType === "rent") {
    housingAtRetire = p.annualRent || 0;
  }
  const carveoutAtRetire = (p.carveouts || []).reduce((sum, c) => {
    return sum + (retireCalYear <= (c.endYear || 9999) ? (c.annual || 0) : 0);
  }, 0);
  //#C0046
  const oneOffAtRetire = computeCashFlowEvents(p.cashFlowEvents, retireCalYear, inflRate * 100, CURRENT_YEAR).total
    / toToday;
  // Income pays every cost, housing and carve-outs included, before savings do; as in the engines.
  const netCost = baseSpend + housingAtRetire + carveoutAtRetire - ssAtRetire - rentalAtRetire - otherIncAtRetire;
  const steadyDraw = Math.max(0, netCost);
  const initDrawEst = Math.max(0, netCost + oneOffAtRetire);
  const pctOf = (draw) => projectedPort > 0 ? (draw / projectedPort) * 100 : 0;
  const initWRpct = pctOf(initDrawEst);
  const steadyWRpct = pctOf(steadyDraw);
  return { initWRpct, steadyWRpct, projectedPort, initDrawEst, steadyDraw, oneOffAtRetire, baseSpend, ssAtRetire, rentalAtRetire,
    otherIncAtRetire, housingAtRetire, carveoutAtRetire, annualAdds, accumRate, nominalRate, inflRate, yrsToRetire };
}

// The header strip's withdrawal rate in percent; null when there is no portfolio to divide by.
export function initialWRpct(p) {
  const r = computeInitialWR(p);
  return r.projectedPort > 0 ? r.steadyWRpct : null;
}
