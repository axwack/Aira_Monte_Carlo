/*
 * 2026 uses the 2026 tables, 2027 the published 2027 tables, later years 2027 raised by the
 * plan's inflation. Expected values worked by hand from IRS Rev. Proc. 2025-32 and 2026-35:
 * https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
 */
import { calcYearTax, getStandardDeduction, getBracketCeiling, getIrmaaCeiling } from "./App";
import { fedTaxYear } from "./engine/buildRothExplorer.js";
import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";

// Age 60, Florida: income minus the standard deduction is taxable income.
const fed = (yr, status, taxable) => {
  const std = getStandardDeduction(60, status, fedTaxYear(yr, 0.03));
  return calcYearTax(60, yr, taxable + std, 0, 0, 0, 0, false, 0.03, status, "FL").fedTax;
};

test("2027 brackets match every base amount the IRS prints", () => {
  for (const [status, printed] of [
    ["mfj", [[25_600, 2_560], [104_050, 11_974], [218_250, 37_098], [416_650, 84_714], [529_100, 120_698], [793_650, 213_290.5]]],
    ["single", [[12_800, 1_280], [52_025, 5_987], [109_125, 18_549], [208_325, 42_357], [264_550, 60_349], [661_375, 199_237.75]]],
  ]) for (const [top, tax] of printed) expect(fed(2027, status, top)).toBeCloseTo(tax, 2);
});

test.each([
  // [year, status, taxable income, tax by hand]: $100 below and $100 above the top of the 12% bracket
  [2026, "mfj", 100_700, 2_480 + 0.12 * 75_900], [2026, "mfj", 100_900, 11_600 + 22],
  [2027, "mfj", 103_950, 2_560 + 0.12 * 78_350], [2027, "mfj", 104_150, 11_974 + 22],
  [2026, "single", 50_300, 1_240 + 0.12 * 37_900], [2026, "single", 50_500, 5_800 + 22],
  [2027, "single", 51_925, 1_280 + 0.12 * 39_125], [2027, "single", 52_125, 5_987 + 22],
  // 2028 at 3%: joint tops 26,368 and 107,171.50 (rounds to 107,172); single 13,184 and 53,585.75 (53,586)
  [2028, "mfj", 107_072, 2_636.8 + 0.12 * 80_704], [2028, "mfj", 107_272, 2_636.8 + 0.12 * 80_804 + 22],
  [2028, "single", 53_486, 1_318.4 + 0.12 * 40_302], [2028, "single", 53_686, 1_318.4 + 0.12 * 40_402 + 22],
])("%s %s, $%s taxable", (yr, status, taxable, tax) => {
  expect(fed(yr, status, taxable)).toBeCloseTo(tax, 1);
});

test("2027 deductions, capital gains and the Medicare line", () => {
  const y27 = fedTaxYear(2027, 0.09);
  expect([getStandardDeduction(60, "mfj", y27), getStandardDeduction(60, "single", y27)]).toEqual([33_200, 16_600]);
  expect([getStandardDeduction(70, "mfj", y27, 68), getStandardDeduction(70, "single", y27)]).toEqual([36_600, 18_700]);
  expect(y27.mfj.ltcg.map((b) => b.hi)).toEqual([102_100, 633_600, Infinity]);
  expect(y27.single.ltcg.map((b) => b.hi)).toEqual([51_050, 563_200, Infinity]);
  expect([getIrmaaCeiling(1, "mfj", y27), getIrmaaCeiling(1, "single", y27)]).toEqual([224_000, 112_000]);
  expect(getBracketCeiling("22", "mfj", y27)).toBe(218_250);
});

test("the waterfall uses the same tables, year by year", () => {
  const Y = new Date().getFullYear();
  const rows = buildWithdrawalWaterfall({
    currentAge: 60, retireAge: 60, endAge: 66, dob: `${Y - 60}-01-01`, inf: 3, sp: 150_000, filingStatus: "mfj", stateOfResidence: "FL",
    accounts: [{ id: "a", category: "pretax", name: "IRA", balance: 4e6 }],
  }).smart.rows;
  for (const r of rows) {
    const t = fedTaxYear(r.yr, 0.03);
    expect(r.fedBrackets.map((b) => b.hi)).toEqual(t.mfj.brackets.map((b) => (b.hi === Infinity ? b.hi : Math.round(b.hi * t.f))));
  }
});
