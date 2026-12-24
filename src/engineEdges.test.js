// Engine edges — TASKS_2026-10-27 item 1 (prove-it pass).
// Assertions use the real row keys: totalPort (year end), needFromPort, totalTax,
// ss, spending, and the four *Start balances.
import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";

const BASE = {
  currentAge: 65, retireAge: 65, endAge: 90,
  sp: 80_000, ssAge: 67, ssb: 24_000, ssCola: 2.4,
  ab: 0, inf: 2.5, filingStatus: "mfj", stateOfResidence: "FL",
  twoHousehold: false, useJointRmdTable: false,
  gkFloor: 48_000, gkCeiling: 115_000, withdrawalBracketTarget: "22",
  irmaaGuard: false, ssTorpedoGuard: true, rothEmergencyReserve: 0, gr: 0.07,
  accounts: [
    { id: "t1", category: "pretax",  name: "401k",    balance: 1_000_000 },
    { id: "t2", category: "roth",    name: "Roth",    balance:   400_000 },
    { id: "t3", category: "taxable", name: "Taxable", balance:   150_000 },
    { id: "t4", category: "cash",    name: "Cash",    balance:    50_000 },
  ],
};
const rowsOf = (p) => buildWithdrawalWaterfall(p).smart.rows;
const startOf = (r) => r.cashStart + r.taxableStart + r.pretaxStart + r.rothStart;

describe("retirement-age boundaries", () => {
  test("retiring the year you are measured: no accumulation, balances are today's", () => {
    const r = rowsOf({ ...BASE, currentAge: 65, retireAge: 65 });
    expect(r[0].age).toBe(65);
    expect(startOf(r[0])).toBe(1_600_000);
  });

  test("already retired (retireAge below currentAge) starts at today's age", () => {
    const r = rowsOf({ ...BASE, currentAge: 70, retireAge: 62 });
    expect(r[0].age).toBe(70);
    expect(startOf(r[0])).toBe(1_600_000);
  });

  test("the last row is exactly the horizon year", () => {
    const r = rowsOf(BASE);
    expect(r[r.length - 1].age).toBe(90);
  });
});

describe("zero and negative inputs", () => {
  test("an empty portfolio produces finite rows that never go below zero", () => {
    const r = rowsOf({ ...BASE, accounts: BASE.accounts.map((a) => ({ ...a, balance: 0 })) });
    expect(r.length).toBeGreaterThan(0);
    for (const row of r) {
      expect(Number.isFinite(row.totalPort)).toBe(true);
      expect(row.totalPort).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(row.totalTax)).toBe(true);
      expect(Number.isFinite(row.needFromPort)).toBe(true);
    }
  });

  test("a $0-spend plan draws nothing for spending (the GK floor must not invent it)", () => {
    // Regression: the floor used to raise a $0 plan to gkFloor from year 2 on,
    // so a cleared spending field silently drew ~$48k/yr. Found 2026-10-30.
    const r = rowsOf({ ...BASE, sp: 0, ssb: 0, ab: 0 });
    for (const row of r) {
      expect(row.spending).toBe(0);
      expect(row.needFromPort).toBe(0);
    }
    // Healthcare risk is deliberately independent of planned spending: it
    // starts at 75, which is why totalTax is not 0 here.
    const hc = r.filter((x) => x.healthcareRisk > 0);
    expect(hc.length).toBeGreaterThan(0);
    for (const row of hc) expect(row.needFromPort).toBe(0);
  });

  test("the GK floor still applies to a plan that does have spending", () => {
    // The fix above must not disable the guardrail: $10k of planned spending
    // with a $48k floor is raised toward the floor, not left at $10k.
    const r = rowsOf({ ...BASE, sp: 10_000 });
    expect(r[1].spending).toBeGreaterThanOrEqual(48_000);
  });

  test("a negative account balance never produces a NaN or negative total", () => {
    const r = rowsOf({
      ...BASE,
      accounts: BASE.accounts.map((a) => (a.category === "cash" ? { ...a, balance: -50_000 } : a)),
    });
    for (const row of r) {
      expect(Number.isFinite(row.totalPort)).toBe(true);
      expect(row.totalPort).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("spouse benefit timing", () => {
  // Primary 65 (b. 1960), spouse two years younger: the spouse's own benefit must
  // start on the spouse's clock (primary age 69), not ride the primary's claim age.
  const P = {
    ...BASE,
    currentAge: 65, retireAge: 65, endAge: 85,
    ssb: 24_000, ssAge: 67, dob: "1960-01-01",
    spouse: { enabled: true, dob: "1962-01-01", ssb: 18_000, ssAge: 67, ssPia: 0 },
  };
  const at = (age) => rowsOf(P).find((r) => r.age === age).ss;

  test("no household benefit before the first claim age", () => {
    expect(at(65)).toBe(0);
    expect(at(66)).toBe(0);
  });

  test("the primary's benefit alone runs from the primary's claim age", () => {
    expect(at(67)).toBe(Math.round(24_000 * 1.024 ** 2));   // today's dollars, two years of COLA
  });

  test("the spouse's benefit adds at the spouse's own claim age", () => {
    const before = at(68);   // spouse is 66
    const after = at(69);    // spouse is 67
    expect(after - before).toBeGreaterThanOrEqual(18_000 * 1.024 ** 4);
    expect(after - before).toBeLessThan(18_000 * 1.024 ** 4 + 1_000);
  });
});

// 0% return / zero-balance depletion boundary.
// A true 0% return only exists in this deterministic engine: `gr` is an override
// honoured for both glidepath phases (buildWithdrawalWaterfall.js:182/488/588), so
// `gr: 0` plus `cashRealReturn: 0` means the portfolio moves by draws alone.
// runMC has no such lever — it always bootstraps SP500/BONDS (App.jsx:977).
// `smile: false` holds planned spending flat at $100k/yr; with ssb/ab at 0 and a
// roth-only account, totalTax is 0 in every row, so each draw is pure spending.
const ZERO = {
  currentAge: 65, retireAge: 65, endAge: 75, // 11 rows, ages 65..75 inclusive
  sp: 100_000, smile: false, ssAge: 67, ssb: 0, ssCola: 0, ab: 0, inf: 0,
  filingStatus: "mfj", stateOfResidence: "FL",
  twoHousehold: false, useJointRmdTable: false,
  gkFloor: 48_000, gkCeiling: 115_000, withdrawalBracketTarget: "22",
  irmaaGuard: false, ssTorpedoGuard: true, rothEmergencyReserve: 0,
  gr: 0, cashRealReturn: 0,
};
const zeroRows = (balance) => rowsOf({
  ...ZERO, accounts: [{ id: "r", category: "roth", name: "Roth", balance }],
});
const HORIZON_NEED = 1_100_000; // 11 years x $100k, no growth to help or hurt

describe("0% return: zero-balance depletion boundary", () => {
  test("funded to the exact horizon lands on exactly $0, never below", () => {
    const rows = zeroRows(HORIZON_NEED);
    expect(rows.length).toBe(11);
    expect(rows[0].age).toBe(65);
    expect(rows[rows.length - 1].age).toBe(75);
    const need = rows.reduce((s, r) => s + Math.round(r.needFromPort), 0);
    const paid = rows.reduce((s, r) => s + Math.round(r.totalWithdrawal), 0);
    expect(need).toBe(HORIZON_NEED);
    expect(paid).toBe(HORIZON_NEED);      // every year fully funded
    expect(rows[rows.length - 1].totalPort).toBe(0);
    for (const row of rows) expect(row.totalPort).toBeGreaterThanOrEqual(0);
  });

  test("one dollar short is absorbed at $0, not carried as a negative balance", () => {
    const rows = zeroRows(HORIZON_NEED - 1);
    const last = rows[rows.length - 1];
    expect(rows.length).toBe(11);                        // horizon still honoured
    expect(Math.round(last.needFromPort)).toBe(100_000);
    expect(Math.round(last.totalWithdrawal)).toBe(99_999); // short by exactly $1
    expect(last.totalPort).toBe(0);
    for (const row of rows) expect(row.totalPort).toBeGreaterThanOrEqual(0);
  });

  test("one dollar over survives by exactly $1 — the boundary is exact", () => {
    const rows = zeroRows(HORIZON_NEED + 1);
    expect(rows[rows.length - 1].totalPort).toBe(1);
  });

  test("at 0% the balance only ever falls by that year's draw", () => {
    const rows = zeroRows(HORIZON_NEED);
    for (let i = 1; i < rows.length; i++) {
      const moved = rows[i - 1].totalPort - rows[i].totalPort;
      expect(moved).toBe(Math.round(rows[i].totalWithdrawal));
    }
  });
});
