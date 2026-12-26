/**
 * College aid, year by year: which tax years count for FAFSA, and what a Roth
 * conversion in each of them costs in tax and in need-based aid.
 *
 * FAFSA reads a tax year's income for the aid year two years later (2026
 * income -> 2028-29). Need = cost of attendance - SAI; aid lost is the drop in
 * need, so a family whose SAI is already above the cost loses nothing.
 * shortcut: assumes the school meets full need; CSS Profile schools use their own
 * formula. Each child's own income and savings are entered once and used every year.
 */
import { studentAid, assetsExempt } from "./fafsaSai";

/** Return the next unique child name like "Child N". */
export function nextChildName(children) {
  const names = new Set(children.map(c => c.name));
  let n = children.length + 1;
  while (names.has(`Child ${n}`)) n++;
  return `Child ${n}`;
}

/** Tax year -> the students whose aid year it feeds. */
export function fafsaIncomeYears(children) {
  const byYear = new Map();
  for (const c of children) {
    const years = Math.min(8, Math.max(1, Math.round(c.years) || 1));   // capped: a typed year (2027) would freeze the tab
    for (let k = 0; k < years; k++) {
      const aid = c.start + k;
      const taxYear = aid - 2;
      if (!byYear.has(taxYear)) byYear.set(taxYear, []);
      byYear.get(taxYear).push({ ...(c.student && { student: c.student }), name: c.name, coa: c.coa || 0, aidYear: `${aid}-${String(aid + 1).slice(2)}` });
    }
  }
  return new Map([...byYear].sort((a, b) => a[0] - b[0]));
}

/**
 * One tax year with `conv` converted: AGI, SAI before/after, aid lost, tax, total cost.
 * Optional income fields: selfEmp (taxed and counted as work), ss (Social Security),
 * adjust (SAI untaxed additions minus offsets), fedTax (actual total tax, Form 1040
 * line 24, with inc.conversion included, replacing the estimate).
 */
export function yearOutcome({ taxYear, students, inc, conv, taxFor, household }) {
  const base = taxFor(taxYear, inc, 0);
  const withC = conv > 0 ? taxFor(taxYear, inc, conv) : base;
  // The tax entered is the return's own total, so it already includes the conversion entered for that year.
  const entered = inc.fedTax > 0 && inc.conversion > 0 ? taxFor(taxYear, inc, inc.conversion) : base;
  const run = (t) => {
    const exempt = assetsExempt({ agi: t.magi, benefits: household.benefits, simpleReturn: household.simpleReturn });
    const paid = inc.fedTax > 0 ? Math.max(0, inc.fedTax + (t.fedTax - entered.fedTax)) : t.fedTax;
    const hh = {
      ...household,
      income: t.magi + (inc.adjust || 0), fedTaxPaid: paid, earned: (inc.wages || 0) + Math.max(0, inc.selfEmp || 0),   // FSA Handbook ch.4: a business loss does not reduce earned income
      ...(exempt && { assets: 0, businessNetWorth: 0 }),
    };
    const each = students.map((st) => {
      const own = st.student || {};
      return studentAid({ household: hh, agi: t.magi, student: exempt ? { ...own, assets: 0 } : own });
    });
    // A negative SAI counts as 0 here: need never exceeds the cost of attendance.
    const need = students.reduce((sum, st, i) => sum + Math.max(0, st.coa - Math.max(0, each[i].sai)), 0);
    return { each, need, exempt };
  };
  const before = run(base);
  const after = conv > 0 ? run(withC) : before;
  const aidLost = before.need - after.need;
  const convTax = withC.totalTax - base.totalTax;
  const cost = convTax + aidLost;
  // Break-even later tax rate: converting pays off only if you'd pay more than this per dollar later.
  return {
    agi: withC.magi, taxable: withC.taxableIncome,
    sai0: before.each[0]?.sai ?? 0, sai1: after.each[0]?.sai ?? 0,
    byStudent: students.map((st, i) => ({ name: st.name, sai0: before.each[i].sai, sai1: after.each[i].sai, pell0: before.each[i].pell, pell1: after.each[i].pell, steps: after.each[i].steps })),
    assetsExempt: after.exempt,
    aidLost, convTax, cost, breakEven: conv > 0 ? cost / conv : null,
  };
}

/**
 * The conversion that saves the most for one tax year: converting X now costs
 * tax + aid lost; converting it later costs laterRate * X. Picks the X (up to the
 * top of the chosen bracket) with the biggest saving, in $1,000 steps, so it sees
 * the point where the SAI passes the cost of attendance and aid stops shrinking.
 */
export function bestConversion({ taxYear, students, inc, taxFor, household, laterRate, bracketTop, step = 1_000 }) {
  let best = { conv: 0, saving: 0 };
  for (let x = step; x <= 2_000_000; x += step) {
    const o = yearOutcome({ taxYear, students, inc, conv: x, taxFor, household });
    if (o.taxable > bracketTop) break;
    const saving = laterRate * x - o.cost;
    if (saving > best.saving) best = { conv: x, saving, convTax: o.convTax, aidLost: o.aidLost, sai1: o.sai1 };
  }
  return best;
}

/**
 * One row per FAFSA tax year.
 * @param {object} o
 * @param {Array<{name,start,years,coa}>} o.children  start = calendar year of the first fall term
 * @param {(year:number) => {wages,other,gains,conversion}} o.incomeFor
 * @param {(year:number, income:object, conversion:number) => {magi,fedTax,totalTax,taxableIncome}} o.taxFor
 * @param {{mfj,familySize,assets,businessNetWorth}} o.household
 * @param {{laterRate:number, bracketTopFor:(year:number)=>number}} [o.suggest]  adds `best` to each row
 */
export function collegeAidRows({ children, incomeFor, taxFor, household, suggest }) {
  const rows = [];
  for (const [taxYear, students] of fafsaIncomeYears(children)) {
    const inc = incomeFor(taxYear);
    const conv = Math.max(0, inc.conversion || 0);
    const o = yearOutcome({ taxYear, students, inc, conv, taxFor, household });
    const best = suggest
      ? bestConversion({ taxYear, students, inc, taxFor, household, laterRate: suggest.laterRate, bracketTop: suggest.bracketTopFor(taxYear) })
      : null;
    rows.push({ taxYear, students, conv, ...o, best });
  }
  return rows;
}

/**
 * Range of outcomes for converting `conv` now at a cost of `cost` (tax + aid lost),
 * when that cost would otherwise stay in savings. Yearly returns are lognormal:
 * ln(1 + r) ~ N(m, s), matched to an arithmetic mean `mean` and volatility `vol`.
 * Both accounts get the same return each year, so only the savings account's
 * yearly tax on its gains (`gainTax`) and the later tax rate separate them.
 * Returns the advantage of converting in future dollars at the 10th/50th/90th
 * percentile and the share of paths where converting comes out ahead.
 */
export function lognormalConversionRange({ conv, cost, laterRate, years, mean = 0.06, vol = 0.15, gainTax = 0.15, paths = 2000, seed = 1 }) {
  const s = Math.sqrt(Math.log(1 + (vol * vol) / ((1 + mean) * (1 + mean))));
  const m = Math.log(1 + mean) - (s * s) / 2;
  let state = seed >>> 0;
  const rand = () => {                         // mulberry32: seeded, so the printout is repeatable
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const adv = [];
  for (let p = 0; p < paths; p++) {
    let ira = 1, savings = 1;
    for (let y = 0; y < years; y++) {
      const r = Math.exp(m + s * normal()) - 1;
      ira *= 1 + r;
      savings *= 1 + (r > 0 ? r * (1 - gainTax) : r);   // gains taxed each year; losses aren't refunded
    }
    adv.push(conv * ira * laterRate - cost * savings);
  }
  adv.sort((a, b) => a - b);
  const at = (q) => adv[Math.min(adv.length - 1, Math.floor(q * adv.length))];
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9), winShare: adv.filter((a) => a > 0).length / adv.length };
}

export const EMPTY_INCOME = { wages: 0, other: 0, gains: 0, conversion: 0, selfEmp: 0, ss: 0, adjust: 0, fedTax: 0 };

const INCOME_KEYS = ["wages", "other", "gains", "selfEmp", "ss"];
/** True if the row holds any income (a conversion or a tax figure alone is not income). */
export const hasIncome = (inc) => INCOME_KEYS.some((k) => inc?.[k]);

/**
 * The College analysis from saved inputs: the one builder both the College tab
 * and the main report use, so the two never show different numbers.
 * `saved` is the shape stored in params.college.
 */
export function buildCollegeAnalysis({ saved = {}, firstYear, profileAssets = 0, pinIncome = () => null, taxFor, bracketTopFor, mfj }) {
  const children = saved.children || [{ name: "Child 1", start: firstYear + 1, years: 4, coa: 40_000 }];
  const hh = saved.household || { familySize: 4, businessNetWorth: 0 };
  const household = { ...hh, assets: saved.assetsOverride ?? profileAssets };
  const laterPct = saved.laterPct ?? 22;
  const bracket = saved.bracket ?? 0.22;
  const income = saved.income || {};
  // Typed in the College tab first, then Tax Room or the plan's wages (pinIncome), then zeros.
  // Saved zeros only count when `typed` marks them as entered on purpose.
  const isTyped = (y) => Boolean(income[y]?.typed) || hasIncome(income[y]);
  const incomeFor = (y) => {
    const { source, ...found } = (!isTyped(y) && pinIncome(y)) || {};
    return { ...EMPTY_INCOME, ...income[y], ...found, conversion: income[y]?.conversion || 0 };
  };
  const incomeSource = (y) => (isTyped(y) ? "Typed Here" : pinIncome(y)?.source || null);
  const allRows = collegeAidRows({
    children, incomeFor, taxFor, household: { ...household, mfj },
    suggest: bracketTopFor ? { laterRate: laterPct / 100, bracketTopFor: (y) => bracketTopFor(y, bracket) } : undefined,
  });
  // No income known: a suggestion would assume $0 and overstate the conversion, so give none.
  const rows = allRows.map((r) => (incomeSource(r.taxYear) ? r : { ...r, best: null, noIncome: true }));
  return { rows, children, household, laterPct, bracket, incomeFor, incomeSource };
}
