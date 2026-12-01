import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";

// ACA premiums before Medicare. Off unless a benchmark is supplied, so these
// profiles are the only ones that exercise it.
//
// A single 62-year-old, cash small enough that spending draws from the pre-tax
// account, so the year has a taxable MAGI inside the subsidy range. `inf: 0`
// keeps the inflation factor at 1, so the numbers are plain 2026 dollars.
const base = {
  currentAge: 62,
  retireAge: 62,
  endAge: 90,
  sp: 40_000,
  ssAge: 67,
  ssb: 0,
  ssCola: 0,
  ab: 0,
  inf: 0,
  filingStatus: "single",
  stateOfResidence: "FL",
  twoHousehold: false,
  useJointRmdTable: false,
  gkFloor: 40_000,
  gkCeiling: 40_000,
  gr: 0,
  acaBenchmarkPremium: 12_000,
  accounts: [
    { id: "a", category: "pretax", name: "401k", balance: 1_000_000 },
    { id: "d", category: "cash",   name: "Cash", balance:    10_000 },
  ],
};

const firstRow = (p) => buildWithdrawalWaterfall(p).smart.rows[0];

describe("ACA premium before Medicare", () => {
  test("off by default: no benchmark, no premium, no subsidy", () => {
    const r = firstRow({ ...base, acaBenchmarkPremium: 0 });
    expect(r.acaPremium).toBe(0);
    expect(r.acaSubsidy).toBe(0);
  });

  test("a modest MAGI earns a credit and the uncovered cost is charged", () => {
    const r = firstRow(base);
    expect(r.acaMagi).toBeGreaterThan(0);
    expect(r.acaPremium).toBeGreaterThan(0);
    expect(r.acaSubsidy).toBeGreaterThan(0);
    // The charge and the credit together are the benchmark: the engine must not
    // invent or lose a dollar of premium between them.
    expect(r.acaPremium + r.acaSubsidy).toBe(12_000);
  });

  test("income past 400% FPL loses the credit and pays the full benchmark", () => {
    const r = firstRow({ ...base, sp: 90_000 });
    expect(r.acaMagi).toBeGreaterThan(62_600); // 400% FPL, single, 2026
    expect(r.acaSubsidy).toBe(0);
    expect(r.acaPremium).toBe(12_000);
  });

  test("the premium is a real cost, not a label", () => {
    // Same plan, ACA on and off: the premium has to reach the draws. Compared
    // in year one, because this plan depletes — a final-balance comparison is
    // zero on both sides and proves nothing.
    const withAca = firstRow(base).fromPretax;
    const without = firstRow({ ...base, acaBenchmarkPremium: 0 }).fromPretax;
    expect(withAca).toBeGreaterThan(without);
  });

  test("coverage follows members under 65, not the account holder", () => {
    // 66 with a 62-year-old spouse: the spouse still buys a plan, so the
    // benchmark is charged at the covered share (1 of 2), not zero.
    const r = firstRow({
      ...base,
      currentAge: 66, retireAge: 66, spAge: 62, filingStatus: "mfj", sp: 60_000,
      acaBenchmarkPremium: 12_000,
    });
    expect(r.acaPremium + r.acaSubsidy).toBe(6_000);
  });
});
