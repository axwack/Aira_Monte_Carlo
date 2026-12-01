/**
 * maxConversionUnderCap.js — the largest Roth conversion that fits under a MAGI cap.
 *
 * Extracted from Step 6.5 of buildWithdrawalWaterfall so that runMC can call the
 * same search instead of keeping its own copy (shrinkToIrmaaCap). One owner for
 * one decision; two sizes of the same conversion is how they drift apart.
 */
export function maxConversionUnderCap({ magiAtConv, convAmt, capMagi }) {
  // The bound that makes this terminate: MAGI = the conversion plus terms that
  // are never negative (true for IRMAA and ACA MAGI), so no conversion above the
  // cap can fit. Clamping `hi` to the cap keeps the range finite by
  // construction — the unbounded version hung ghostSettings, where a conversion
  // that moved between passes kept re-entering the loop.
  const hi = Math.min(Math.floor(convAmt), Math.round(capMagi));
  if (!Number.isFinite(hi) || hi <= 0) return convAmt;   // nothing to size
  if (magiAtConv(hi) <= capMagi) return hi;              // the whole range fits
  let lo = 0, top = hi;
  // 40 halvings covers any finite range; the clamp above is what guarantees
  // termination, not the counter.
  for (let i = 0; i < 40 && top - lo > 1; i++) {
    const mid = Math.floor((lo + top) / 2);
    if (magiAtConv(mid) <= capMagi) lo = mid; else top = mid;
  }
  return lo;
}
