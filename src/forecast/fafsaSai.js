/**
 * Federal Student Aid Index (SAI), parent side of Formula A (dependent student).
 *
 * Source: U.S. Department of Education, "2027-28 Student Aid Index (SAI) and
 * Pell Grant Eligibility Guide" (June 2026), Formula A and Tables A1-A5.
 * https://fsapartners.ed.gov/sites/default/files/2026-06/2728StudentAidIndexSAIandPellGrantEligibilityGuide.pdf
 *
 * A tax year's income feeds the aid year two years later (2026 income ->
 * 2028-29 FAFSA). The 2028-29 tables are not published yet, so later years use
 * these. shortcut: student's own contribution and the Pell/auto-zero income
 * tests are left out; this only measures how parent income moves the SAI.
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
export function parentContribution({ income = 0, fedTaxPaid = 0, earned = 0, mfj = true, familySize = 3, assets = 0, businessNetWorth = 0 }) {
  const size = Math.max(2, Math.round(familySize) || 2);
  const ipa = size <= 6 ? T.ipa[size] : T.ipa[6] + (size - 6) * T.ipaEachExtra;
  const eea = Math.min(T.eeaRate * Math.max(0, earned), T.eeaMax);
  const pai = income - (fedTaxPaid + payrollAllowance(Math.max(0, earned), mfj) + ipa + eea);
  const pca = Math.max(0, Math.round((Math.max(0, assets) + businessAdjust(businessNetWorth)) * T.assetRate));
  const paai = pai + pca;
  return { pai, pca, paai, contribution: contributionFromAai(paai) };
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
