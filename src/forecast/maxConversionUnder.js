/**
 * Largest whole-dollar amount in [0, hi] with fn(amount) <= limit.
 *
 * fn must not decrease as the amount grows (tax, MAGI and taxable income all
 * rise with a conversion, though not in a straight line once Social Security
 * starts becoming taxable). Bisection handles the uneven slope; a straight-line
 * estimate does not.
 */
export function maxConversionUnder(fn, limit, hi) {
  if (!(hi > 0) || fn(0) > limit) return 0;
  if (fn(hi) <= limit) return Math.floor(hi);
  let lo = 0;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fn(mid) <= limit) lo = mid; else hi = mid;
  }
  return lo;
}
