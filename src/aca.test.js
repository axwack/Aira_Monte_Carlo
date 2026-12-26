/**
 * ACA Premium Tax Credit model — §16 / §17 Phase 1.
 *
 * Hand-calculated against TAX_REFERENCE.md → "ACA Premium Tax Credit". The point
 * of this engine is to stop the conversion planner recommending a conversion that
 * destroys more subsidy than it saves in tax, so the properties that matter are:
 * the cliff sits exactly where the law puts it, the marginal cost of the next
 * dollar is right, and both regimes are modelled rather than one being assumed.
 */
import {
  federalPovertyLevel, applicablePercentage, computeAcaSubsidy,
  acaMagiCeiling, marginalSubsidyCost,
  FPL_TABLES, CLIFF_PCT,
} from './engine/aca.js';

const Y = 2026;   // 2026 coverage uses the 2025 HHS guidelines as published

describe('federalPovertyLevel', () => {
  test('single person, contiguous US, matches the published table', () => {
    expect(federalPovertyLevel(1, 'NJ', Y)).toBe(15_650);
  });

  test('each additional person adds the published increment', () => {
    expect(federalPovertyLevel(2, 'NJ', Y)).toBe(15_650 + 5_500);
    expect(federalPovertyLevel(4, 'NJ', Y)).toBe(15_650 + 5_500 * 3);
  });

  test('Alaska and Hawaii use their own higher tables', () => {
    expect(federalPovertyLevel(1, 'AK', Y)).toBe(FPL_TABLES[Y].AK.first);
    expect(federalPovertyLevel(1, 'HI', Y)).toBe(FPL_TABLES[Y].HI.first);
    expect(federalPovertyLevel(1, 'AK', Y)).toBeGreaterThan(federalPovertyLevel(1, 'NJ', Y));
  });

  test('an unknown or missing state falls back to the contiguous table', () => {
    expect(federalPovertyLevel(1, null, Y)).toBe(15_650);
    expect(federalPovertyLevel(1, 'ZZ', Y)).toBe(15_650);
  });

  test('a plan year uses the guidelines published the January before, not inflated', () => {
    // HHS two-person figures: 2025 guidelines for 2026 coverage, 2026 guidelines for 2027.
    expect(['NJ', 'AK', 'HI'].map((st) => federalPovertyLevel(2, st, 2026))).toEqual([21_150, 26_430, 24_320]);
    expect(['NJ', 'AK', 'HI'].map((st) => federalPovertyLevel(2, st, 2027))).toEqual([21_640, 27_050, 24_890]);
  });

  test('years past the last published table are estimated from it', () => {
    expect(federalPovertyLevel(1, 'NJ', 2030, 2.5)).toBeCloseTo(15_960 * 1.025 ** 3, 4);
  });

  test('household size is floored at 1', () => {
    expect(federalPovertyLevel(0, 'NJ', Y)).toBe(15_650);
  });
});

describe('applicablePercentage', () => {
  test('statutory regime: no credit above 400% FPL — the cliff', () => {
    expect(applicablePercentage(401, true)).toBeNull();
    expect(applicablePercentage(400, true)).not.toBeNull();
  });

  test('enhanced regime: capped at 8.5% with no upper limit', () => {
    expect(applicablePercentage(401, false)).toBeCloseTo(0.085, 6);
    expect(applicablePercentage(5000, false)).toBeCloseTo(0.085, 6);
  });

  test('interpolates linearly inside a band, as the statute defines it', () => {
    // Enhanced 200–250% runs 2.0% → 4.0%; the midpoint must be 3.0%.
    expect(applicablePercentage(225, false)).toBeCloseTo(0.03, 6);
  });

  test('uses the percentages the IRS published for the year', () => {
    // Rev. Proc. 2025-25 (2026) and Rev. Proc. 2026-26 (2027).
    expect([120, 133, 150, 200, 250, 350].map((p) => applicablePercentage(p, true, 2026))).toEqual([0.021, 0.021, 0.0419, 0.066, 0.0844, 0.0996]);
    expect([120, 133, 150, 200, 250, 350].map((p) => applicablePercentage(p, true, 2027))).toEqual([0.0215, 0.0215, 0.043, 0.0678, 0.0866, 0.1022]);
  });

  test('is monotonic — more income never lowers your required contribution %', () => {
    let prev = -1;
    for (let p = 100; p <= 400; p += 5) {
      const v = applicablePercentage(p, true);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('computeAcaSubsidy', () => {
  const BASE = { householdSize: 2, state: 'NJ', benchmarkPremium: 18_000, year: Y, cliffReturns: true };
  const fpl2 = 15_650 + 5_500;   // $21,150

  test('PTC = benchmark − applicable% × MAGI (hand-calculated)', () => {
    const magi = fpl2 * 3;                       // exactly 300% FPL
    const r = computeAcaSubsidy({ ...BASE, magi });
    expect(r.fplPct).toBeCloseTo(300, 6);
    expect(r.applicablePct).toBeCloseTo(0.0996, 6);   // statutory 300–400% flat
    expect(r.ptc).toBeCloseTo(18_000 - 0.0996 * magi, 4);
    expect(r.netPremium).toBeCloseTo(0.0996 * magi, 4);
  });

  test('THE CLIFF: one dollar over 400% FPL destroys the whole credit', () => {
    const at    = computeAcaSubsidy({ ...BASE, magi: fpl2 * 4 });
    const over  = computeAcaSubsidy({ ...BASE, magi: fpl2 * 4 + 1 });
    expect(at.ptc).toBeGreaterThan(0);
    expect(over.ptc).toBe(0);
    expect(over.overCliff).toBe(true);
    expect(over.reason).toBe('over_cliff');
  });

  test('no cliff under the enhanced regime — the same income keeps a credit', () => {
    const over = computeAcaSubsidy({ ...BASE, cliffReturns: false, magi: fpl2 * 6 });
    expect(over.overCliff).toBe(false);
    // 8.5% of a large MAGI exceeds the benchmark, so the credit is zero — but by
    // the formula, not by a cliff. The distinction matters for the guard.
    expect(over.reason).not.toBe('over_cliff');
  });

  test('below 100% FPL is reported, not silently zeroed', () => {
    const r = computeAcaSubsidy({ ...BASE, magi: 5_000 });
    expect(r.ptc).toBe(0);
    expect(r.reason).toBe('below_medicaid_floor');
    expect(r.eligible).toBe(false);
  });

  test('a benchmark below the required contribution yields no credit, not a negative one', () => {
    const r = computeAcaSubsidy({ ...BASE, benchmarkPremium: 500, magi: fpl2 * 3.5 });
    expect(r.ptc).toBe(0);
    expect(r.netPremium).toBe(500);
  });

  test('a bigger household gets a bigger credit at the same income', () => {
    const magi = 60_000;
    const two  = computeAcaSubsidy({ ...BASE, magi, householdSize: 2 });
    const four = computeAcaSubsidy({ ...BASE, magi, householdSize: 4 });
    expect(four.ptc).toBeGreaterThan(two.ptc);
  });

  test('no benchmark premium entered ⇒ no credit, and it does not throw', () => {
    const r = computeAcaSubsidy({ ...BASE, benchmarkPremium: 0, magi: 50_000 });
    expect(r.ptc).toBe(0);
    expect(Number.isFinite(r.fplPct)).toBe(true);
  });

  test('survives junk input', () => {
    expect(() => computeAcaSubsidy()).not.toThrow();
    expect(computeAcaSubsidy({ magi: NaN }).ptc).toBe(0);
  });
});

describe('acaMagiCeiling — what the conversion sizer caps against', () => {
  test('statutory: exactly 400% FPL', () => {
    expect(acaMagiCeiling({ householdSize: 2, state: 'NJ', year: Y, cliffReturns: true }))
      .toBeCloseTo((15_650 + 5_500) * (CLIFF_PCT / 100), 6);
  });

  test('2027: a couple loses the whole credit one dollar past $86,560', () => {
    const p = { householdSize: 2, state: 'NJ', benchmarkPremium: 24_000, year: 2027 };
    expect(acaMagiCeiling(p)).toBe(86_560);
    expect(computeAcaSubsidy({ ...p, magi: 86_560 }).ptc).toBeCloseTo(24_000 - 0.1022 * 86_560, 4);
    expect(computeAcaSubsidy({ ...p, magi: 86_561 }).ptc).toBe(0);
  });

  test('enhanced: Infinity — never invent a ceiling the law does not have', () => {
    // A guard that caps here would under-convert for no reason: with no cliff the
    // cost is smooth and belongs in the marginal price, not a hard limit.
    expect(acaMagiCeiling({ householdSize: 2, cliffReturns: false })).toBe(Infinity);
  });
});

describe('marginalSubsidyCost — the number §17 needs', () => {
  const BASE = { householdSize: 2, state: 'NJ', benchmarkPremium: 18_000, year: Y, cliffReturns: true };
  const fpl2 = 15_650 + 5_500;

  test('inside a flat band the cost per dollar equals the applicable percentage', () => {
    // 300–400% is flat at 9.96%, so each extra MAGI dollar costs 9.96c of subsidy.
    const r = marginalSubsidyCost({ ...BASE, magi: fpl2 * 3.2 }, 1_000);
    expect(r.costPerDollar).toBeCloseTo(0.0996, 4);
    expect(r.crossesCliff).toBe(false);
  });

  test('a conversion that crosses the cliff is flagged and priced at the full credit', () => {
    const justUnder = fpl2 * 4 - 500;
    const r = marginalSubsidyCost({ ...BASE, magi: justUnder }, 1_000);
    expect(r.crossesCliff).toBe(true);
    // Losing the entire remaining credit for $1,000 of extra income — the exact
    // trade the planner must never make blindly.
    expect(r.subsidyLost).toBeGreaterThan(1_000);
    expect(r.costPerDollar).toBeGreaterThan(1);
  });

  test('under the enhanced regime the same conversion never crosses a cliff', () => {
    const r = marginalSubsidyCost({ ...BASE, cliffReturns: false, magi: fpl2 * 4 - 500 }, 1_000);
    expect(r.crossesCliff).toBe(false);
  });
});
