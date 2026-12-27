/** Four tax rules the plan must follow. Expected figures are worked by hand; every household here is made up. */
import { runMC, calcYearTax } from "./App";
import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";
import { fundConversion } from "./engine/conversionFunding.js";

const njTax = (age, draw, status, year = 2026) => calcYearTax(age, year, draw, 0, 0, 0, 0, false, 0.03, status, "NJ").stateTax;

describe("New Jersey income tax", () => {
  test("no standard deduction: $1,000 exemptions only", () => {
    expect(njTax(61, 50_000, "single")).toBe(1_215);   // 49,000: 280 + 262.50 + 175 + 497.25
    expect(njTax(67, 200_000, "mfj")).toBe(8_443);     // 196,000 after four exemptions: 5,512.50 + 46,000 x 6.37%
  });
  test("the 62+ retirement exclusion steps down at $100,000 and ends at $150,000", () => {
    expect(njTax(62, 50_000, "single")).toBe(0);
    expect(njTax(67, 100_000, "mfj")).toBe(0);
    expect(njTax(67, 100_001, "mfj")).toBe(735);       // half excluded, 46,000 taxed
    expect(njTax(67, 150_001, "mfj")).toBe(5_292);     // nothing excluded, 146,001 taxed
  });
  test("brackets don't rise with inflation", () => {
    expect(njTax(61, 200_000, "mfj", 2046)).toBe(njTax(61, 200_000, "mfj", 2026));
  });
});

describe("IRA money that pays the conversion tax", () => {
  const quarter = (x) => 0.25 * x;
  test("comes out of the room there was for income", () => {
    expect(fundConversion({ amount: 100_000, isTotal: true, available: 1e6, addedTax: quarter, outsideFunds: 5_000 }))
      .toEqual({ total: 100_000, converted: 80_000, tax: 25_000, fromIra: 20_000 });
  });
  test("a pinned conversion is kept, with the tax money on top", () => {
    const f = fundConversion({ amount: 75_000, isTotal: false, available: 1e6, addedTax: quarter, outsideFunds: 0 });
    expect(f.total).toBeCloseTo(100_000, -1);
    expect(f.converted).toBeCloseTo(75_000, -1);
  });

  const allIra = {
    currentAge: 63, retireAge: 63, endAge: 75, sp: 60_000, ssAge: 70, ssb: 0, inf: 2.5, filingStatus: "mfj", stateOfResidence: "FL",
    accounts: [{ id: "1", category: "pretax", balance: 2_000_000 }], rothConversionTarget: "fill_22", taxFunding: "outside_cash",
  };
  test("is in the year's income, and stays inside the bracket and the Medicare limit", () => {
    for (const irmaaGuard of [false, true]) {
      const rows = buildWithdrawalWaterfall({ ...allIra, irmaaGuard }).smart.rows.filter((r) => r.conversionAmount > 0);
      expect(rows.length).toBeGreaterThan(3);
      for (const r of rows) {
        expect(r.convTaxFromPretax).toBeGreaterThan(0);
        expect(Math.abs(r.magi - (r.fromPretax + (r.rmd || 0) + r.conversionAmount + r.convTaxFromPretax))).toBeLessThan(5);
        expect(r.taxableIncome).toBeLessThanOrEqual(r.bracketTopYr + 5);
        if (irmaaGuard && r.age >= 65) expect(r.irmaa).toBe(0);
      }
    }
  });
});

describe("HSA money", () => {
  const plan = (category, age) => ({
    currentAge: age, retireAge: age, endAge: age + 2, sp: 50_000, ssAge: 70, ssb: 0, inf: 0, filingStatus: "single", stateOfResidence: "FL",
    accounts: [{ id: "1", category: "cash", balance: 20_000 }, { id: "2", category, balance: 400_000 }],
  });
  const first = (p) => buildWithdrawalWaterfall(p).smart.rows[0];

  test("is spent last, taxed as income, plus 20% before 65", () => {
    const young = first(plan("hsa", 60)), old = first(plan("hsa", 66));
    expect(young.fromHsa).toBeGreaterThan(30_000);
    expect(young.magi).toBeCloseTo(young.fromHsa, -1);
    expect(young.earlyPenalty).toBeCloseTo(0.2 * young.fromHsa, -1);
    expect(old.earlyPenalty).toBe(0);
    expect(first({ ...plan("hsa", 60), accounts: [...plan("hsa", 60).accounts, { id: "3", category: "roth", balance: 90_000 }] }).fromHsa).toBe(0);
  });
  test("costs the main simulation money too", () => {
    const left = (category) => runMC({ ...plan(category, 60), endAge: 64 }, 64, 200, 42, false).term.p50;
    expect(left("hsa")).toBeLessThan(left("roth") - 40_000);
  });
});
