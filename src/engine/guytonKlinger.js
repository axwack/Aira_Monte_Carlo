
//#C0036
//#C0037
//#C0038
export const GK_INFLATION_CAP = 0.06;

//#C0039
export const GK_BAND_PCT = 0.20;    //#C0040

export const GK_ADJUST_PCT = 0.10;  //#C0041

export const GK_LONGEVITY_YEARS = 15; //#C0042

export function guytonKlingerWithdrawal(
    portfolioValue,
    initialWR,
    lastWithdrawal,
    lastReturn,
    inflationRate,
    floor,
    ceiling,
    yearsRemaining = Infinity,
    incomeOffset = 0,
    fixedCosts = 0,
    // Optional sink for WHAT the guardrail did this year. The function has
    // always applied the cut/raise and then thrown that fact away by returning
    // only a dollar figure, so nothing downstream — not the schedule, not the
    // chart, not the "how often do the guardrails bind?" summary — could say
    // whether a year was cut, raised, or left alone without re-deriving it from
    // the paper's rules (a second copy that would drift). Callers that pass
    // nothing keep the old numeric return exactly.
    out = null
  ) {
    if (out) { out.event = null; out.reason = null; out.currentWR = null; }
    // NaN guards — fall back to safe values if any parameter is invalid
    if (isNaN(portfolioValue) || portfolioValue <= 0) return floor || 0;
    if (isNaN(lastWithdrawal)) lastWithdrawal = floor || 0;
    if (isNaN(lastReturn)) lastReturn = 0;
    if (isNaN(inflationRate)) inflationRate = 0.02;
    if (isNaN(initialWR)) initialWR = 0.04;
    if (isNaN(incomeOffset)) incomeOffset = 0;
    if (isNaN(fixedCosts)) fixedCosts = 0;

    // GK Rule: Withdrawal/Inflation — adjust by CPI only when prior-year return ≥ 0,
    // and cap the inflation pass-through per the original paper.
    const cappedInfl = Math.min(GK_INFLATION_CAP, inflationRate);
    let w =
      lastReturn >= 0 ? lastWithdrawal * (1 + cappedInfl) : lastWithdrawal;

    // Guard: if the baseline draw is already fully covered by income at
    // retirement (initialWR <= 0), skip the band adjustments entirely —
    // otherwise currentWR <= 0.8*0 is always true and fires a meaningless
    // +10% raise every year regardless of portfolio health.
    if (initialWR > 0) {
      // This ratio has to track the same quantity initialWR was calibrated
      // against — net portfolio need (gross withdrawal minus SS/annuity/
      // otherIncome, plus housing/carveouts), not the gross withdrawal `w`.
      // Otherwise a retiree whose SS starts at retirement gets a currentWR
      // far above initialWR every year, which triggers a bogus
      // capital-preservation cut no matter how healthy the portfolio is.
      const netNeed = Math.max(0, w - incomeOffset) + fixedCosts;
      const currentWR = portfolioValue !== 0 ? netNeed / portfolioValue : 0;

      // GK Prosperity Rule: WR drops 20% below initial → +10%
      if (currentWR <= initialWR * (1 - GK_BAND_PCT)) {
        w *= 1 + GK_ADJUST_PCT;
        if (out) { out.event = "raise"; out.reason = "prosperity"; }
      }
      // GK Capital Preservation Rule: WR rises 20% above initial → -10%.
      // GK Longevity Rule: skip the cut when ≤15 years remaining.
      else if (currentWR >= initialWR * (1 + GK_BAND_PCT) && yearsRemaining > GK_LONGEVITY_YEARS) {
        w *= 1 - GK_ADJUST_PCT;
        if (out) { out.event = "cut"; out.reason = "preservation"; }
      } else if (out && currentWR >= initialWR * (1 + GK_BAND_PCT)) {
        // The band was crossed but the longevity rule blocked the cut — worth
        // distinguishing from "nothing happened", because it is the guardrail
        // deliberately standing down near the end of the plan.
        out.reason = "longevity-hold";
      }
      if (out) out.currentWR = currentWR;
    }

    // Custom safety belt (not from the GK paper): clamp to floor/ceiling.
    //
    // A bind here reports its OWN event type, `constrained`, rather than folding
    // into "cut"/"raise". Different cause, different remedy: a band rule fires
    // because the portfolio drifted from the reference withdrawal rate, whereas
    // this fires because the user's own gkFloorPct/gkCeilingPct settings left the
    // rule nowhere to go. Merging them would let the headline number claim
    // market-driven adjustments that were really produced by a slider — and it
    // fixes an inverted signal, since tightening the band makes binding MORE
    // frequent while leaving cutRate/raiseRate unchanged or lower.
    //
    // Detection compares `w` BEFORE the clamp. Testing the returned value against
    // the band can never show a bind, because it has already been pulled inside
    // it. The 1e-9 tolerance absorbs float noise on a value that landed exactly
    // on a limit through multiplication.
    const clampedW = Math.max(floor || 0, Math.min(ceiling || Infinity, w));
    if (out && Number.isFinite(w)) {
      if (Number.isFinite(ceiling) && w > ceiling + 1e-9) {
        out.event = "constrained";
        out.reason = "ceiling-bind";
      } else if (floor != null && w < floor - 1e-9) {
        out.event = "constrained";
        out.reason = "floor-bind";
      }
    }
    return clampedW;
}

//#C0032
export const GK_FLOOR_DEFAULT_PCT = 65;
export const GK_CEILING_DEFAULT_PCT = 135;
