import { buildConversionLadder } from "./engine/rothConversionPlan.js";

// IRMAA-Safe means one thing: cap MAGI at the tier-1 floor, at every age.
//
// It used to mean "fill the 22% bracket, plus the IRMAA guard from 63", while
// the waterfall's own "irmaa" target capped at tier 1 at every age. Two rules,
// one name. The test below pinpoints the difference: at 55 the guard is not on,
// so the old mapping filled the 22% bracket and the MAGI that resulted sat
// above the tier — a conversion that never touches a Medicare premium, sold as
// IRMAA-safe.
//
// `inf: 0` keeps the inflation factor at 1, so the cap is the 2026 nominal
// $218,000 and the assertions can be plain dollars. Cash covers year-one
// spending, so there is no taxable draw and no realized gain: MAGI = totInc.
const P = {
  currentAge: 55,
  retireAge: 55,
  endAge: 90,
  sp: 60_000,
  ssAge: 67,
  ssb: 60_000,
  ssCola: 0,
  ab: 0,
  inf: 0,
  filingStatus: "mfj",
  stateOfResidence: "FL",
  twoHousehold: false,
  useJointRmdTable: false,
  gkFloor: 60_000,
  gkCeiling: 60_000,
  gr: 0,
  accounts: [
    { id: "a", category: "pretax", name: "401k", balance: 2_000_000 },
    { id: "b", category: "roth",   name: "Roth", balance:   100_000 },
    { id: "d", category: "cash",   name: "Cash", balance:   600_000 },
  ],
};

const TIER1_MFJ_2026 = 218_000;
const firstYear = (mode) => buildConversionLadder(P, mode).rows[0];

describe("IRMAA-Safe caps MAGI at tier 1 before 63 too", () => {
  test("the conversion year is 55, so the old age-63 guard would not have bound", () => {
    expect(firstYear("irmaa_safe").age).toBe(55);
  });

  test("MAGI stays at or under the tier-1 floor", () => {
    expect(firstYear("irmaa_safe").magi).toBeLessThanOrEqual(TIER1_MFJ_2026);
  });

  test("it still converts a meaningful amount rather than collapsing to zero", () => {
    expect(firstYear("irmaa_safe").conv).toBeGreaterThan(0);
    // Being under the cap is not enough — the cap has to be used. The engine
    // bisects to the largest conversion that fits, so MAGI lands within a few
    // dollars of the tier rather than leaving the room unclaimed.
    expect(firstYear("irmaa_safe").magi).toBeGreaterThan(TIER1_MFJ_2026 - 10);
  });

  test("filling the 22% bracket instead does overshoot the tier", () => {
    // This is what the old mapping did at 55. The 22% ceiling is 211,400 of
    // TAXABLE income; the deduction sits on top, so MAGI lands well above the
    // 218,000 tier. Without this contrast the first assertion could pass on a
    // mapping that never converts at all.
    expect(firstYear("fill_22").totInc).toBeGreaterThan(TIER1_MFJ_2026);
  });
});
