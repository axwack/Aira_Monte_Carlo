/**
 * ssClaimFactor.js — how a worker's OWN Social Security retirement benefit
 * changes with the age it is claimed. One place for the rule.
 *
 * It used to live only in `src/ask/askPlan.js` as `claimFactor`, which meant the
 * chat had a copy the rest of the engine could not see. The rules are SSA's:
 *
 * - Full retirement age (FRA) rises from 65 to 67 by birth year (SSA, "Full
 *   Retirement Age" table):
 *     1937 or earlier 65      1938 65+2mo   1939 65+4mo   1940 65+6mo
 *     1941 65+8mo     1942 65+10mo          1943–1954 66
 *     1955 66+2mo     1956 66+4mo           1957 66+6mo   1958 66+8mo
 *     1959 66+10mo    1960 or later 67
 * - Claiming BEFORE FRA cuts the FRA benefit by 5/9 of 1% per month for the
 *   first 36 months, and 5/12 of 1% for each further month. The earliest an own
 *   retirement benefit can start is 62, so for FRA 67 the largest cut is 60
 *   months: 36×5/9 + 24×5/12 = 30%, i.e. 70% of the FRA amount.
 * - Waiting past FRA adds a delayed retirement credit of 2/3 of 1% per month
 *   (8% a year) up to age 70. No credit accrues past 70.
 *
 * Everything is worked in whole months (Math.round) because SSA's fractions
 * are monthly: 66 + 8 months is not 66.67. A birth year of 1960 or later gets
 * FRA 67, and a missing/unknown birth year is treated as 1960 rather than
 * throwing — the modern value is the safe default.
 *
 * Not modelled here, deliberately: the earnings test (noted in
 * survivorBenefit.js as unmodelled too), and spousal top-ups (50% of the
 * higher earner's PIA, into which delayed credits do NOT flow — a different
 * rule, and the caller's business).
 *
 * VERIFY BEFORE RELYING ON THE FRACTIONS: SSA's own published table is the
 * authority; if it disagrees with this file, this file is wrong.
 */

/** Earliest age an OWN retirement benefit can start (SSA). Survivor benefit is 60. */
export const OWN_CLAIM_MIN_AGE = 62;
/** Last age that earns delayed retirement credits (SSA). */
export const OWN_CLAIM_MAX_AGE = 70;

/**
 * Full retirement age for someone born in `birthYear`, as a fractional age
 * (66 + 8 months is 66.666…). Not rounded: the claim reduction is applied in
 * months, and rounding 66+8mo to 67 would misprice every early claim.
 *
 * @param {number|string} birthYear
 * @returns {number} 65 … 67
 */
export function retirementFra(birthYear) {
  const y = Number(birthYear);
  if (!Number.isFinite(y) || y <= 0) return 67;        // no birth year: modern FRA
  if (y <= 1937) return 65;
  if (y <= 1942) return 65 + ((y - 1937) * 2) / 12;    // 1938→65+2mo … 1942→65+10mo
  if (y <= 1954) return 66;
  if (y <= 1959) return 66 + ((y - 1954) * 2) / 12;     // 1955→66+2mo … 1959→66+10mo
  return 67;
}

/**
 * Share of the full-retirement-age benefit received by claiming at `claimAge`.
 *
 * `claimAge` is clamped to 62–70: SSA pays no own retirement benefit before 62
 * and grants no delayed credit after 70, so 60 and 72 are not meaningful inputs
 * and must not quietly return a different (wrong) number.
 *
 * @param {number} claimAge      age the worker claims their own benefit
 * @param {number} birthYear     birth year of the worker claiming
 * @returns {number} 0.70 … 1.32 (FRA 67: 0.70 at 62, 1.24 at 70)
 */
export function claimFactor(claimAge, birthYear) {
  const fra = retirementFra(birthYear);
  const age = Math.min(OWN_CLAIM_MAX_AGE, Math.max(OWN_CLAIM_MIN_AGE, Number(claimAge)));
  const months = Math.round((age - fra) * 12);

  if (months >= 0) {
    // Delayed retirement credit: 2/3 of 1% per month, 8% a year.
    return 1 + (months * (2 / 3)) / 100;
  }
  const early = -months;
  // First 36 months at 5/9 of 1% per month, any further months at 5/12 of 1%.
  const cut = (Math.min(early, 36) * (5 / 9)) / 100 + (Math.max(0, early - 36) * (5 / 12)) / 100;
  return 1 - cut;
}
