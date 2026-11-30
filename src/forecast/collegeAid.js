/**
 * College aid, year by year: which tax years count for FAFSA, and what a Roth
 * conversion in each of them costs in tax and in need-based aid.
 *
 * FAFSA reads a tax year's income for the aid year two years later (2026
 * income -> 2028-29). Need = cost of attendance - SAI; aid lost is the drop in
 * need, so a family whose SAI is already above the cost loses nothing.
 * shortcut: assumes the school meets full need and leaves out the student's own
 * contribution; CSS Profile schools use their own formula.
 */
import { parentContribution, SAI_2027_28 } from "./fafsaSai";

/** Tax year -> the students whose aid year it feeds. */
export function fafsaIncomeYears(children) {
  const byYear = new Map();
  for (const c of children) {
    const years = Math.max(1, Math.round(c.years) || 1);
    for (let k = 0; k < years; k++) {
      const aid = c.start + k;
      const taxYear = aid - 2;
      if (!byYear.has(taxYear)) byYear.set(taxYear, []);
      byYear.get(taxYear).push({ name: c.name, coa: c.coa || 0, aidYear: `${aid}-${String(aid + 1).slice(2)}` });
    }
  }
  return new Map([...byYear].sort((a, b) => a[0] - b[0]));
}

const sai = (hh) => Math.max(SAI_2027_28.saiFloor, parentContribution(hh).contribution);

/**
 * One row per FAFSA tax year.
 * @param {object} o
 * @param {Array<{name,start,years,coa}>} o.children  start = calendar year of the first fall term
 * @param {(year:number) => {wages,other,gains,conversion}} o.incomeFor
 * @param {(year:number, income:object, conversion:number) => {magi,fedTax,totalTax}} o.taxFor
 * @param {{mfj,familySize,assets,businessNetWorth}} o.household
 */
export function collegeAidRows({ children, incomeFor, taxFor, household }) {
  const rows = [];
  for (const [taxYear, students] of fafsaIncomeYears(children)) {
    const inc = incomeFor(taxYear);
    const conv = Math.max(0, inc.conversion || 0);
    const base = taxFor(taxYear, inc, 0);
    const withC = conv > 0 ? taxFor(taxYear, inc, conv) : base;
    const hh = { ...household, income: base.magi, fedTaxPaid: base.fedTax, earned: inc.wages || 0 };
    const sai0 = sai(hh);
    const sai1 = conv > 0 ? sai({ ...hh, income: withC.magi, fedTaxPaid: withC.fedTax }) : sai0;
    const need = (s) => students.reduce((t, st) => t + Math.max(0, st.coa - s), 0);
    const aidLost = need(sai0) - need(sai1);
    const convTax = withC.totalTax - base.totalTax;
    rows.push({ taxYear, students, conv, agi: withC.magi, sai0, sai1, aidLost, convTax, cost: convTax + aidLost });
  }
  return rows;
}
