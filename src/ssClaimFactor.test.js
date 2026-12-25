import { claimFactor, retirementFra, OWN_CLAIM_MIN_AGE, OWN_CLAIM_MAX_AGE } from "./engine/ssClaimFactor.js";

/**
 * Expected values are SSA's published tables, not derived from the code:
 *   - "Full Retirement Age" / SSA retirement-age table (FRA by birth year)
 *   - "Early or delayed retirement" table: the percentage of the FRA amount
 *     received at each claim age (5/9 of 1% a month for the first 36 months
 *     before FRA, 5/12 of 1% for months beyond that, 2/3 of 1% a month after FRA).
 */
describe("retirementFra — SSA's retirement FRA by birth year", () => {
  test.each([
    [1937, 65], [1938, 65 + 2 / 12], [1939, 65 + 4 / 12], [1940, 65 + 6 / 12],
    [1941, 65 + 8 / 12], [1942, 65 + 10 / 12], [1943, 66], [1954, 66],
    [1955, 66 + 2 / 12], [1956, 66 + 4 / 12], [1957, 66 + 6 / 12], [1958, 66 + 8 / 12],
    [1959, 66 + 10 / 12], [1960, 67], [1969, 67], [2010, 67],
  ])("born %i → %s", (year, expected) => {
    expect(retirementFra(year)).toBeCloseTo(expected, 6);
  });

  test("no birth year means the modern FRA, not a throw", () => {
    expect(retirementFra(undefined)).toBe(67);
    expect(retirementFra("")).toBe(67);
  });
});

describe("claimFactor — the percentage of the FRA benefit", () => {
  test("FRA 67 (born 1960 or later): 62 → 70%, 65 → 86.7%, 70 → 124%", () => {
    // SSA's table for FRA 67.
    expect(claimFactor(62, 1969)).toBeCloseTo(0.70, 6);     // 60 months early: 36×5/9 + 24×5/12 = 30%
    expect(claimFactor(63, 1969)).toBeCloseTo(0.75, 6);
    expect(claimFactor(64, 1969)).toBeCloseTo(0.80, 6);
    expect(claimFactor(65, 1969)).toBeCloseTo(0.8667, 3);
    expect(claimFactor(66, 1969)).toBeCloseTo(0.9333, 3);
    expect(claimFactor(67, 1969)).toBeCloseTo(1, 6);
    expect(claimFactor(68, 1969)).toBeCloseTo(1.08, 6);     // 2/3 of 1% a month = 8% a year
    expect(claimFactor(69, 1969)).toBeCloseTo(1.16, 6);
    expect(claimFactor(70, 1969)).toBeCloseTo(1.24, 6);
  });

  test("FRA 66 (born 1943–1954): 62 → 75%, 70 → 132%", () => {
    expect(claimFactor(62, 1950)).toBeCloseTo(0.75, 6);
    expect(claimFactor(63, 1950)).toBeCloseTo(0.80, 6);
    expect(claimFactor(66, 1950)).toBeCloseTo(1, 6);
    expect(claimFactor(70, 1950)).toBeCloseTo(1.32, 6);
  });

  test("a fractional FRA is applied in months, not rounded to the nearest year", () => {
    // Born 1955: FRA 66y2m. Claiming at 62 is 50 months early:
    // 36×5/9 + 14×5/12 = 25.83%, so 74.17%.
    expect(claimFactor(62, 1955)).toBeCloseTo(0.7417, 3);
    // Born 1959: FRA 66y10m. Claiming at 62 is 58 months early: 20% + 22×5/12 = 29.17%.
    expect(claimFactor(62, 1959)).toBeCloseTo(0.7083, 3);
  });

  test("the 5/9-then-5/12 bend lands exactly at 36 months before FRA", () => {
    // FRA 67. At 64 (36 months early) the cut is 36×5/9 = 20%; at 63 (48 months)
    // it is 20% + 12×5/12 = 25% — the extra year costs 5 points, not 6.67.
    expect(claimFactor(64, 1969)).toBeCloseTo(0.80, 6);
    expect(claimFactor(63, 1969)).toBeCloseTo(0.75, 6);
    expect(claimFactor(64, 1969) - claimFactor(63, 1969)).toBeCloseTo(0.05, 6);
  });

  test("claiming at the FRA is exactly the FRA amount, for every birth year", () => {
    for (const y of [1937, 1940, 1950, 1955, 1959, 1960, 1990]) {
      expect(claimFactor(retirementFra(y), y)).toBeCloseTo(1, 6);
    }
  });

  test("clamped to SSA's 62–70 window", () => {
    expect([OWN_CLAIM_MIN_AGE, OWN_CLAIM_MAX_AGE]).toEqual([62, 70]);
    expect(claimFactor(60, 1969)).toBeCloseTo(claimFactor(62, 1969), 6);
    expect(claimFactor(72, 1969)).toBeCloseTo(claimFactor(70, 1969), 6);
    expect(claimFactor(75, 1969)).toBeCloseTo(1.24, 6);
  });

  test("never decreases as you wait", () => {
    let prev = 0;
    for (let age = 62; age <= 70; age += 0.5) {
      const f = claimFactor(age, 1969);
      expect(f).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = f;
    }
  });

  test("the old ask copy gave the same numbers where a live claim can use it", () => {
    // src/ask/askPlan.js: claimFactor(70, 1969) = 1.24 and claimFactor(62, 1969) = 0.70
    // are pinned by src/askPlan.test.js; these are the same two figures.
    expect(claimFactor(70, 1969)).toBeCloseTo(1.24, 6);
    expect(claimFactor(62, 1969)).toBeCloseTo(0.70, 6);
  });
});
