/** On 1 January the calendar moves but the 2026 tax tables don't: they must be indexed. */
test("in 2027 the 2026 brackets are raised by one year of inflation", () => {
  const RealDate = Date;
  global.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super("2027-01-10T12:00:00Z"); }
    static now() { return new RealDate("2027-01-10T12:00:00Z").getTime(); }
  };
  try {
    jest.isolateModules(() => {
      const { calcYearTax } = require("./App");
      const { buildWithdrawalWaterfall } = require("./engine/buildWithdrawalWaterfall.js");
      const tax = (inf) => calcYearTax(60, 2027, 300000, 0, 0, 0, 0, false, inf, "mfj", "PA");
      expect(tax(0.025).fedTax).toBeLessThan(tax(0).fedTax);
      const row = buildWithdrawalWaterfall({ currentAge: 60, retireAge: 60, endAge: 70, dob: "1967-01-01", inf: 2.5, sp: 90000, filingStatus: "mfj", stateOfResidence: "PA", accounts: [{ id: "a", category: "pretax", name: "k", balance: 2e6 }] }).smart.rows[0];
      expect(row.yr).toBe(2027);
      expect(row.fedBrackets[0].hi).toBe(Math.round(24800 * 1.025));
    });
  } finally { global.Date = RealDate; }
});
