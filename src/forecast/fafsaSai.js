/**
 * Federal Student Aid Index (SAI), Formula A (dependent student).
 *
 * Source: U.S. Department of Education, "2027-28 Student Aid Index (SAI) and
 * Pell Grant Eligibility Guide" (June 2026), Formula A and Tables A1-A5.
 * https://fsapartners.ed.gov/sites/default/files/2026-06/2728StudentAidIndexSAIandPellGrantEligibilityGuide.pdf
 *
 * A tax year's income feeds the aid year two years later (2026 income ->
 * 2028-29 FAFSA). The 2028-29 tables are not published yet, so later years use
 * these. shortcut: non-filer parents (SAI -1,500) are not modeled.
 * CSS Profile schools use their own formula, not this one.
 */
export const SAI_2027_28 = {
  awardYear: "2027-28",
  // Table A2: income protection allowance by family size (student included).
  ipa: { 2: 30_300, 3: 37_720, 4: 46_590, 5: 54_970, 6: 64_290 },
  ipaEachExtra: 7_260,
  eeaRate: 0.35, eeaMax: 5_200,          // Formula A line 7
  assetRate: 0.12,                       // line 16; Table A4 asset protection is $0 at every age
  saiFloor: -1_500,
  studentIpa: 12_220, studentIncomeRate: 0.5, studentAssetRate: 0.2,   // SAI guide p.9, Formula A lines 25, 29, 35
  // Spec Guide Vol. 5, "AGI Threshold Exceeded Flag" and "Parent/Dependent Student Required to Provide Assets" (pp.12-16).
  // https://fsapartners.ed.gov/sites/default/files/2026-06/2728FSGVol5EditsandRejects.pdf
  assetAgiLimit: 60_000,
  // 2025 HHS poverty guidelines, 90 FR 5917 (SAI guide p.4: use the prior-prior year).
  // shortcut: 48 states and D.C. only; add Alaska and Hawaii tables when the state is passed in.
  povertyBase: 15_650, povertyPerPerson: 5_500,
  // shortcut: 2027-28 Pell amounts are unpublished; these are 2026-27 (not re-verified), update when announced.
  pellMax: 7_395, pellMin: 740,
  // Table A5: [AAI over, base contribution, marginal rate]. From -8,900 to 22,600
  // it is 22% of AAI; below -8,900 a flat -1,958.
  a5: [[45_600, 12_336, 0.47], [39_900, 10_056, 0.40], [34_000, 8_050, 0.34], [28_300, 6_397, 0.29], [22_600, 4_972, 0.25]],
};
const T = SAI_2027_28;

/** Table A3: adjusted net worth of businesses/farms. */
function businessAdjust(nw) {
  if (!(nw >= 1)) return 0;
  if (nw <= 180_000) return 0.4 * nw;
  if (nw <= 540_000) return 72_000 + 0.5 * (nw - 180_000);
  if (nw <= 905_000) return 252_000 + 0.6 * (nw - 540_000);
  return 471_000 + (nw - 905_000);
}

/** Table A1 payroll tax allowance on combined income earned from work. */
function payrollAllowance(earned, mfj) {
  const hiCap = mfj ? 250_000 : 200_000;
  const oasdiBase = mfj ? 352_200 : 176_100;   // tax year 2025 wage base, as published
  const hi = 0.0145 * Math.min(earned, hiCap) + 0.0235 * Math.max(0, earned - hiCap);
  return Math.round(hi) + Math.round(0.062 * Math.min(earned, oasdiBase));
}

/** Table A5. */
function contributionFromAai(aai) {
  if (aai < -8_900) return -1_958;
  const band = T.a5.find(([over]) => aai > over);
  return Math.round(band ? band[1] + band[2] * (aai - band[0]) : 0.22 * aai);
}

/**
 * Parents' contribution for one dependent student.
 * @param {object} o
 * @param {number} o.income      parents' AGI plus untaxed additions (a Roth conversion adds to AGI)
 * @param {number} o.fedTaxPaid  parents' federal income tax
 * @param {number} o.earned      income earned from work (wages, self-employment), both parents
 * @param {boolean} o.mfj
 * @param {number} o.familySize  household size, student included
 * @param {number} o.assets      cash, savings and investments (not retirement accounts or the home)
 * @param {number} o.businessNetWorth
 */
// familySize defaults to 4, matching the College tab.
export function parentContribution({ income = 0, fedTaxPaid = 0, earned = 0, mfj = true, familySize = 4, assets = 0, businessNetWorth = 0 }) {
  const size = Math.max(2, Math.round(familySize) || 2);
  const ipa = size <= 6 ? T.ipa[size] : T.ipa[6] + (size - 6) * T.ipaEachExtra;
  const eea = Math.min(T.eeaRate * Math.max(0, earned), T.eeaMax);
  const payroll = payrollAllowance(Math.max(0, earned), mfj);
  const pai = income - (fedTaxPaid + payroll + ipa + eea);
  const pca = Math.max(0, Math.round((Math.max(0, assets) + businessAdjust(businessNetWorth)) * T.assetRate));
  const paai = pai + pca;
  return { fedTaxPaid, payroll, ipa, eea, pai, pca, paai, contribution: contributionFromAai(paai) };
}

/**
 * How much a conversion raises the SAI: the same household with `conversion`
 * added to income and `extraFedTax` added to tax paid (tax paid is an allowance,
 * so part of the conversion's tax comes back as a lower SAI).
 */
export function saiIncreaseFromConversion(base, conversion, extraFedTax) {
  const before = Math.max(T.saiFloor, parentContribution(base).contribution);
  const after = Math.max(T.saiFloor, parentContribution({ ...base, income: base.income + conversion, fedTaxPaid: base.fedTaxPaid + extraFedTax }).contribution);
  return after - before;
}

/** Student's own contribution (SAI guide pp.8-9, lines 20-36). `parentsPaai` below zero adds to the student's allowance. */
export function studentContribution({ income = 0, taxPaid = 0, wages = 0, assets = 0 } = {}, parentsPaai = 0) {
  const w = Math.max(0, wages);
  const allow = taxPaid + payrollAllowance(w, false) + T.studentIpa + Math.max(0, -parentsPaai);
  return {
    fromIncome: Math.max(0, Math.round((income - allow) * T.studentIncomeRate)),
    fromAssets: Math.max(0, Math.round(Math.max(0, assets) * T.studentAssetRate)),
  };
}

/**
 * Whether FAFSA skips the asset questions (Spec Guide Vol. 5, dependent student):
 * a listed federal benefit, or parents' AGI under $60,000 with no Schedule A, B,
 * D, E, F or H and Schedule C within +/- $10,000. Foreign filers are not modeled.
 */
export function assetsExempt({ agi, benefits = false, simpleReturn = false }) {
  return Boolean(benefits) || (agi < T.assetAgiLimit && Boolean(simpleReturn));
}

/**
 * One student's SAI and Pell standing. `agi` is the parents'.
 * SAI guide: step 1 max-Pell test, 175% / 225% single parent (pp.2-4), on AGI plus foreign
 * exclusion only, so other SAI additions in household.income are deliberately left out;
 * step 2, SAI <= 0 is maximum and SAI > max - min is out (p.2); step 3 minimum Pell,
 * 275% / 325% single parent and SAI < 2 x max (pp.2, 25-26).
 */
export function studentAid({ household, agi, student }) {
  const parent = parentContribution(household);
  const own = studentContribution(student, parent.paai);
  const size = Math.max(2, Math.round(household.familySize ?? 4) || 2);
  const poverty = T.povertyBase + T.povertyPerPerson * (size - 1);
  const single = household.mfj === false;
  const atMost = (mult) => agi <= Math.round(poverty * mult);
  const autoMax = agi > 0 && atMost(single ? 2.25 : 1.75);
  const sum = parent.contribution + own.fromIncome + own.fromAssets;
  const raw = Math.max(T.saiFloor, sum);
  const sai = autoMax ? Math.min(raw, 0) : raw;
  const pell = autoMax || sai <= 0 ? "Maximum"
    : sai <= T.pellMax - T.pellMin ? "Partial"
    : atMost(single ? 3.25 : 2.75) && sai < 2 * T.pellMax ? "Minimum" : "None";
  return { sai, pell, steps: { parent, own, floored: sum < T.saiFloor, capped: sai < raw } };
}
