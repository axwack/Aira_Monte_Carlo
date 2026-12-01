import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";

// Regression: the IRMAA-capped Roth conversion used to be sized from
// PRE-conversion income, so the conversion raised taxable Social Security and
// the MAGI that resulted overshot the tier-1 cap it was sized to.
//
// The case below is the one in the handoff (MFJ, SS $80k, other income $20k).
// `inf: 0` keeps the inflation factor at 1, so the cap is the 2026 nominal
// tier-1 floor and the assertion can be a plain dollar check.
const P = {
  currentAge: 63,
  retireAge: 63,
  endAge: 90,
  sp: 60_000,
  ssAge: 62,
  ssb: 80_000,
  ssCola: 0,
  ab: 20_000,          // "other" $20k, taxed as ordinary income
  inf: 0,
  filingStatus: "mfj",
  stateOfResidence: "FL",
  twoHousehold: false,
  useJointRmdTable: false,
  gkFloor: 60_000,
  gkCeiling: 60_000,
  rothConversionTarget: "irmaa",
  irmaaGuard: false,
  ssTorpedoGuard: true,
  rothEmergencyReserve: 0,
  gr: 0,
  accounts: [
    { id: "a", category: "pretax",  name: "401k",    balance: 2_000_000 },
    { id: "b", category: "roth",    name: "Roth",    balance:   100_000 },
    { id: "c", category: "taxable", name: "Taxable", balance:   100_000 },
    { id: "d", category: "cash",    name: "Cash",    balance:   100_000 },
  ],
};

const CAP_MFJ_2026 = 218_000;

describe("IRMAA-capped conversion re-sizes against actual MAGI", () => {
  const first = buildWithdrawalWaterfall(P).smart.rows[0];

  test("the first row is the 63-year-old conversion year", () => {
    expect(first.age).toBe(63);
  });

  test("MAGI does not overshoot the tier-1 cap", () => {
    // The bug produced roughly $266k here against the same $218k cap.
    expect(first.magi).toBeLessThanOrEqual(CAP_MFJ_2026);
  });

  test("the conversion still fills the cap rather than collapsing to zero", () => {
    // Guards the lazy fix: clamping the conversion to 0 would also pass the
    // assertion above, and would throw away the whole point of the feature.
    // Bisection lands within a couple of dollars of the cap.
    expect(first.magi).toBeGreaterThan(CAP_MFJ_2026 - 10);
  });
});
