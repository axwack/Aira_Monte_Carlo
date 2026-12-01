import { acaMagi } from "./engine/aca.js";

// ACA MAGI is not IRMAA MAGI. The marketplace adds back the non-taxable part of
// Social Security, and yearTax(...).magi leaves it out — so reuse of that field
// would understate income before 65, overstate the credit, and size a Roth
// conversion too large. These pin the difference.
describe("acaMagi — untaxed Social Security is added back", () => {
  test("a fully taxable benefit adds nothing", () => {
    expect(acaMagi({ magi: 100_000, grossSocialSecurity: 40_000, taxableSocialSecurity: 40_000 }))
      .toBe(100_000);
  });

  test("an untaxed benefit is added in full", () => {
    expect(acaMagi({ magi: 100_000, grossSocialSecurity: 40_000, taxableSocialSecurity: 0 }))
      .toBe(140_000);
  });

  test("a partly taxable benefit adds only the untaxed slice", () => {
    // 85% of 40,000 is taxable at the top tier, so 6,000 comes back.
    expect(acaMagi({ magi: 100_000, grossSocialSecurity: 40_000, taxableSocialSecurity: 34_000 }))
      .toBe(106_000);
  });

  test("no Social Security leaves MAGI untouched", () => {
    expect(acaMagi({ magi: 87_500 })).toBe(87_500);
  });

  test("a taxable figure above the gross cannot subtract income", () => {
    // Defensive: the caller should never pass this, but a negative add-back
    // would quietly raise the subsidy.
    expect(acaMagi({ magi: 100_000, grossSocialSecurity: 10_000, taxableSocialSecurity: 12_000 }))
      .toBe(100_000);
  });
});
