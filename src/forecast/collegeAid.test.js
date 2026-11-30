import { fafsaIncomeYears, collegeAidRows, bestConversion, lognormalConversionRange, buildCollegeAnalysis } from "./collegeAid";
import { parentContribution } from "./fafsaSai";

test("each aid year reads income from two years earlier; siblings share a tax year", () => {
  const m = fafsaIncomeYears([
    { name: "A", start: 2027, years: 4, coa: 50_000 },
    { name: "B", start: 2029, years: 4, coa: 30_000 },
  ]);
  expect([...m.keys()]).toEqual([2025, 2026, 2027, 2028, 2029, 2030]);
  expect(m.get(2025)).toEqual([{ name: "A", coa: 50_000, aidYear: "2027-28" }]);
  expect(m.get(2027).map((s) => s.name)).toEqual(["A", "B"]);
  expect(m.get(2030)[0].aidYear).toBe("2032-33");
});

// Flat 20% tax stand-in: keeps the test about the aid math, not the tax code.
const taxFor = (_y, inc, conv) => {
  const magi = (inc.wages || 0) + (inc.other || 0) + (inc.gains || 0) + conv;
  return { magi, taxableIncome: magi, fedTax: 0.2 * magi, totalTax: 0.2 * magi };
};
const household = { mfj: true, familySize: 4, assets: 0, businessNetWorth: 0 };

test("aid lost is the drop in need, capped by cost of attendance, summed over students", () => {
  const children = [{ name: "A", start: 2028, years: 1, coa: 60_000 }, { name: "B", start: 2028, years: 1, coa: 60_000 }];
  const inc = { wages: 90_000, other: 0, gains: 0, conversion: 40_000 };
  const [row] = collegeAidRows({ children, incomeFor: () => inc, taxFor, household });
  const sai = (income) => parentContribution({ ...household, income, fedTaxPaid: 0.2 * income, earned: 90_000 }).contribution;
  expect(row.taxYear).toBe(2026);
  expect(row.sai0).toBe(sai(90_000));
  expect(row.sai1).toBe(sai(130_000));
  expect(row.aidLost).toBe(2 * (row.sai1 - row.sai0));   // both still show need
  expect(row.convTax).toBe(8_000);
  expect(row.cost).toBe(8_000 + row.aidLost);
  expect(row.breakEven).toBeCloseTo((8_000 + row.aidLost) / 40_000);   // cost per converted dollar
});

test("no aid lost when the SAI is already above the cost of attendance", () => {
  const children = [{ name: "A", start: 2028, years: 1, coa: 5_000 }];
  const inc = { wages: 250_000, other: 0, gains: 0, conversion: 40_000 };
  const [row] = collegeAidRows({ children, incomeFor: () => inc, taxFor, household });
  expect(row.sai0).toBeGreaterThan(5_000);
  expect(row.aidLost).toBe(0);
  expect(row.cost).toBe(row.convTax);
});

test("suggests no conversion while each dollar would cost aid, and fills the bracket once aid is gone", () => {
  const args = { taxYear: 2026, taxFor, household, laterRate: 0.22, bracketTop: 150_000 };
  const inc = { wages: 90_000 };
  // Big need: each converted dollar loses aid on top of the 20% tax, so it costs more than 22% later.
  expect(bestConversion({ ...args, inc, students: [{ coa: 90_000 }] }).conv).toBe(0);
  // SAI already above the cost of attendance: only tax, 20% < 22%, so fill to the bracket top.
  const rich = bestConversion({ ...args, inc: { wages: 140_000 }, students: [{ coa: 5_000 }] });
  expect(rich.conv).toBe(10_000);
  expect(rich.saving).toBeCloseTo(0.02 * 10_000);
});

test("rows carry the suggestion when asked", () => {
  const children = [{ name: "A", start: 2028, years: 1, coa: 5_000 }];
  const [row] = collegeAidRows({
    children, incomeFor: () => ({ wages: 140_000 }), taxFor, household,
    suggest: { laterRate: 0.22, bracketTopFor: () => 150_000 },
  });
  expect(row.best.conv).toBe(10_000);
});

test("lognormal range: with no tax on savings gains the years cancel; taxed savings tip it to the Roth", () => {
  // Owner's example: $4,096 for $901 of aid lost, later rate equal to the cost rate.
  const base = { conv: 4096, cost: 901, laterRate: 901 / 4096, years: 18 };
  const even = lognormalConversionRange({ ...base, gainTax: 0 });
  expect(Math.abs(even.p10)).toBeLessThan(1e-6);
  expect(Math.abs(even.p90)).toBeLessThan(1e-6);
  const taxed = lognormalConversionRange({ ...base, gainTax: 0.15 });
  expect(taxed.p50).toBeGreaterThan(0);
  expect(taxed.winShare).toBeGreaterThan(0.9);
  expect(lognormalConversionRange({ ...base, gainTax: 0.15 })).toEqual(taxed);   // seeded: repeatable
});

test("buildCollegeAnalysis: saved inputs first, then a Tax Room year, then zeros; same rows as the tab", () => {
  const saved = { children: [{ name: "A", start: 2028, years: 2, coa: 30_000 }], income: { 2026: { wages: 80_000, conversion: 10_000 } }, laterPct: 24 };
  const pinIncome = (y) => (y === 2027 ? { wages: 60_000, other: 0, gains: 0, conversion: 0 } : null);
  const a = buildCollegeAnalysis({ saved, firstYear: 2026, profileAssets: 5_000, pinIncome, taxFor, bracketTopFor: () => 200_000, mfj: true });
  expect(a.household.assets).toBe(5_000);
  expect(a.laterPct).toBe(24);
  expect(a.incomeFor(2026).wages).toBe(80_000);
  expect(a.incomeFor(2027).wages).toBe(60_000);
  expect(a.rows.map((r) => r.taxYear)).toEqual([2026, 2027]);
  expect(a.rows[0].conv).toBe(10_000);
  expect(a.rows[0].best).not.toBeNull();
});
