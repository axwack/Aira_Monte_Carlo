import { maxConversionUnder } from "./maxConversionUnder";
import { parentContribution, saiIncreaseFromConversion } from "./fafsaSai";
import { calcYearTax } from "../App";

describe("maxConversionUnder", () => {
  test("finds the largest amount under the limit on an uneven slope", () => {
    const fn = (a) => (a <= 10_000 ? a : 10_000 + 1.85 * (a - 10_000));   // Social Security kicks in at 10k
    const x = maxConversionUnder(fn, 50_000, 1_000_000);
    expect(fn(x)).toBeLessThanOrEqual(50_000);
    expect(fn(x + 1)).toBeGreaterThan(50_000);
  });
  test("returns 0 when already over the limit, and hi when it all fits", () => {
    expect(maxConversionUnder((a) => 120_000 + a, 100_000, 50_000)).toBe(0);
    expect(maxConversionUnder((a) => a, 100_000, 40_000)).toBe(40_000);
  });
});

describe("This Year panel limits, on calcYearTax", () => {
  // MFJ, 66, $60k Social Security, $30k other income: the review's example.
  const outcome = (amt) => calcYearTax(66, 2026, 0, 60_000, 30_000, 0, amt, false, 0.025, "mfj", "FL");

  test("filling 12% counts the Social Security the conversion makes taxable", () => {
    const top12 = 100_800;
    const conv = maxConversionUnder((a) => outcome(a).taxableIncome, top12, top12);
    expect(outcome(conv).taxableIncome).toBeLessThanOrEqual(top12);
    // The old panel added the conversion to a fixed taxable income and overshot 12%.
    const oldConv = top12 - outcome(0).taxableIncome;
    expect(outcome(oldConv).taxableIncome).toBeGreaterThan(top12);
  });

  test("an income limit of $100k keeps MAGI with the conversion at or under $100k", () => {
    const conv = maxConversionUnder((a) => outcome(a).magi, 100_000, 500_000);
    expect(conv).toBeGreaterThan(0);
    expect(outcome(conv).magi).toBeLessThanOrEqual(100_000);
    expect(outcome(conv + 1).magi).toBeGreaterThan(100_000);
  });

  test("a tax limit uses the whole budget", () => {
    const baseTax = outcome(0).totalTax;
    const conv = maxConversionUnder((a) => outcome(a).totalTax - baseTax, 10_000, 500_000);
    expect(outcome(conv).totalTax - baseTax).toBeLessThanOrEqual(10_000);
    expect(outcome(conv + 100).totalTax - baseTax).toBeGreaterThan(9_900);
  });
});

describe("FAFSA SAI, 2027-28 Formula A parent side", () => {
  test("matches the guide's worked example (Table 11): parents' contribution $12,198", () => {
    const r = parentContribution({
      income: 167_332, fedTaxPaid: 40_326, earned: 95_456 + 85_002, mfj: true,
      familySize: 7, assets: 24_789 + 48_574,
    });
    expect(r.pai).toBe(36_451);
    expect(r.pca).toBe(8_804);
    expect(r.paai).toBe(45_255);
    expect(r.contribution).toBe(12_198);
  });

  test("a conversion raises the SAI by 47% of what is left after its federal tax, at high income", () => {
    const base = { income: 200_000, fedTaxPaid: 25_000, earned: 150_000, mfj: true, familySize: 4, assets: 100_000 };
    expect(saiIncreaseFromConversion(base, 10_000, 2_200)).toBe(Math.round(0.47 * 7_800));
  });

  test("low income stays at the floor: no aid cost", () => {
    const base = { income: 20_000, fedTaxPaid: 0, earned: 20_000, mfj: true, familySize: 4, assets: 0 };
    expect(saiIncreaseFromConversion(base, 1_000, 0)).toBe(0);
  });
});
