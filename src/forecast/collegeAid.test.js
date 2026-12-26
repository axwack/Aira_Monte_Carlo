import { fafsaIncomeYears, yearOutcome, collegeAidRows, bestConversion, lognormalConversionRange, buildCollegeAnalysis, nextChildName } from "./collegeAid";
import { parentContribution, studentAid, assetsExempt } from "./fafsaSai";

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

test("a negative SAI never pushes need above the cost of attendance", () => {
  const children = [{ name: "A", start: 2028, years: 1, coa: 60_000 }];
  const inc = { wages: 20_000, other: 0, gains: 0, conversion: 80_000 };
  const [row] = collegeAidRows({ children, incomeFor: () => inc, taxFor, household });
  expect(row.sai0).toBeLessThan(0);
  expect(row.sai1).toBeGreaterThan(0);
  expect(row.aidLost).toBe(row.sai1);   // need falls from the full 60,000 to 60,000 - sai1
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
  // The tax and lost aid shown under the headline add up to the cost behind the saving.
  expect(row.best.convTax + row.best.aidLost).toBeCloseTo(0.22 * row.best.conv - row.best.saving);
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

test("income source order: typed, then found income over saved zeros, then none with no suggestion", () => {
  const zeros = { wages: 0, other: 0, gains: 0, conversion: 5_000 };
  const saved = {
    children: [{ name: "A", start: 2027, years: 4, coa: 40_000 }],
    income: { 2026: zeros, 2027: { wages: 50_000 }, 2028: { ...zeros, typed: true } },
  };
  const pinIncome = (y) => (y >= 2026 ? { source: "Tax Room", wages: 70_000, other: 20_000, ss: 0 } : null);
  const a = buildCollegeAnalysis({ saved, firstYear: 2026, pinIncome, taxFor, bracketTopFor: () => 200_000, mfj: true });
  const row = (y) => a.rows.find((r) => r.taxYear === y);
  expect(a.incomeSource(2026)).toBe("Tax Room");
  expect(a.incomeFor(2026)).toMatchObject({ wages: 70_000, other: 20_000, conversion: 5_000 });
  expect(row(2026).agi).toBe(95_000);
  expect(a.incomeFor(2027)).toMatchObject({ wages: 50_000, other: 0 });
  expect(a.incomeSource(2028)).toBe("Typed Here");          // a zero entered on purpose is kept
  expect(a.incomeFor(2028).wages).toBe(0);
  expect(row(2028).best).not.toBeNull();
  expect(a.incomeSource(2025)).toBeNull();
  expect(row(2025)).toMatchObject({ best: null, noIncome: true });
});

// Expected values worked from the 2027-28 SAI guide, Formula A: family of 4, MFJ, $40,000 wages.
const hh4 = { mfj: true, familySize: 4, earned: 40_000, income: 117_000, fedTaxPaid: 6_000 };

test("student income and savings add to the SAI", () => {
  const sai = (student) => studentAid({ household: hh4, agi: 117_000, student }).sai;
  expect(sai({})).toBe(17_295);
  expect(sai({ assets: 12_000 })).toBe(19_695);
  expect(sai({ income: 4_577 })).toBe(17_295);
  expect(sai({ income: 20_000 })).toBe(21_185);
});

test("assets are skipped for a benefit, or low AGI with a simple return", () => {
  expect(assetsExempt({ agi: 117_000, benefits: true })).toBe(true);
  expect(assetsExempt({ agi: 59_999, simpleReturn: true })).toBe(true);
  expect(assetsExempt({ agi: 60_000, simpleReturn: true })).toBe(false);
  expect(assetsExempt({ agi: 30_000 })).toBe(false);
  const args = { taxYear: 2026, students: [{ name: "A", coa: 60_000, student: { assets: 12_000 } }], inc: { wages: 117_000 }, conv: 0, taxFor };
  const rich = { ...household, assets: 100_000 };
  expect(yearOutcome({ ...args, household: rich }).sai0).toBeGreaterThan(yearOutcome({ ...args, household: { ...rich, benefits: true } }).sai0);
  expect(yearOutcome({ ...args, household: { ...rich, benefits: true } }).sai0).toBe(yearOutcome({ ...args, household }).sai0 - 2_400);
});

test("Pell: automatic maximum up to 175% of poverty, none far above it", () => {
  const at = (agi) => studentAid({ household: { ...hh4, income: agi, fedTaxPaid: 0 }, agi, student: {} });
  expect(at(34_000)).toMatchObject({ sai: -1_500, pell: "Maximum" });
  expect(at(56_263).pell).toBe("Maximum");   // 175% of $32,150
  expect(at(56_263).sai).toBeLessThanOrEqual(0);
  expect(at(117_000).pell).toBe("None");
});

test("self-employment counts as work; adjustments and an actual tax figure feed the SAI", () => {
  const args = { taxYear: 2026, students: [{ coa: 60_000 }], conv: 0, taxFor, household };
  const sai = (inc) => yearOutcome({ ...args, inc }).sai0;
  const flat = (_y, inc) => ({ magi: (inc.other || 0) + (inc.selfEmp || 0), taxableIncome: 0, fedTax: 0, totalTax: 0 });
  const as = (inc) => yearOutcome({ ...args, taxFor: flat, inc }).sai0;
  expect(as({ selfEmp: 100_000 })).toBeLessThan(as({ other: 100_000 }));
  expect(sai({ wages: 100_000, adjust: 5_000 })).toBeGreaterThan(sai({ wages: 100_000 }));
  expect(sai({ wages: 100_000, fedTax: 30_000 })).toBeLessThan(sai({ wages: 100_000 }));
});

test("a year typed into Years is capped, not looped", () => {
  expect(fafsaIncomeYears([{ name: "A", start: 2028, years: 2027, coa: 1 }]).size).toBe(8);
});

describe("nextChildName", () => {
  test("single Child 1 -> Child 2", () => {
    expect(nextChildName([{ name: "Child 1" }])).toBe("Child 2");
  });

  test("Child 2 -> Child 3", () => {
    expect(nextChildName([{ name: "Child 2" }])).toBe("Child 3");
  });

  test("gap: Child 1 and Child 3 -> Child 4", () => {
    expect(nextChildName([{ name: "Child 1" }, { name: "Child 3" }])).toBe("Child 4");
  });

  test("renamed child: [Sam] -> Child 2", () => {
    expect(nextChildName([{ name: "Sam" }])).toBe("Child 2");
  });

  test("empty list -> Child 1", () => {
    expect(nextChildName([])).toBe("Child 1");
  });

  test("multiple gaps: Child 1, Child 5 -> Child 3 (length+1=3, free)", () => {
    expect(nextChildName([{ name: "Child 1" }, { name: "Child 5" }])).toBe("Child 3");
  });
});

test("a business loss lowers AGI but not income earned from work", () => {
  const seen = (selfEmp) => yearOutcome({
    taxYear: 2025, students: [{ name: "Kid", coa: 90_000 }], conv: 0, household: { mfj: true, familySize: 4 },
    inc: { wages: 10_000, selfEmp }, taxFor: () => ({ magi: 100_000, fedTax: 5_000, totalTax: 5_000, taxableIncome: 70_000 }),
  }).sai0;
  expect(seen(-8_000)).toBe(seen(0));
  expect(seen(8_000)).toBeLessThan(seen(0));
});

// Worked by hand from the 2027-28 SAI guide, Formula A: AGI 120,000 - (tax 7,000 + payroll 3,060 + IPA 46,590 + EEA 5,200)
// = 58,150; 12,336 + 47% x (58,150 - 45,600) = 18,235.
test("tax from the return already includes the conversion entered that year", () => {
  const inc = { wages: 40_000, other: 0, conversion: 80_000, fedTax: 7_000 };
  const args = { taxYear: 2025, students: [{ name: "Kid", coa: 90_000 }], inc, conv: 80_000, taxFor };
  const hh = { mfj: true, familySize: 4, assets: 500_000, businessNetWorth: 0 };
  const o = yearOutcome({ ...args, household: { ...hh, benefits: true } });
  expect(o.sai1).toBe(18_235);
  expect(o.assetsExempt).toBe(true);
  expect(o.byStudent[0].steps.parent).toMatchObject({ fedTaxPaid: 7_000, payroll: 3_060, ipa: 46_590, eea: 5_200, pai: 58_150, pca: 0, contribution: 18_235 });
  expect(yearOutcome({ ...args, household: { ...hh, benefits: false } }).sai1).toBe(18_235 + 0.47 * 60_000);
});
