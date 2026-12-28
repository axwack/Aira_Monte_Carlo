/*
 * Rules the simulation (App.jsx) and the waterfall engine must share. Each of these was once
 * right in the engine and wrong in App.jsx while every test passed (audit, 2026-12-28).
 * Made-up households only.
 */
import * as App from "./App";
import * as engine from "./engine/buildRothExplorer.js";
import { buildWithdrawalWaterfall, stdDed } from "./engine/buildWithdrawalWaterfall.js";
import { computeInitialWR } from "./engine/initialWR.js";
import { LIVE_STRATEGIES } from "./engine/withdrawalStrategies.js";

const YEAR = new Date().getFullYear();
const base = {
  ...App.BLANK_PROFILE, currentAge: 67, retireAge: 67, endAge: 90, inf: 2.5, smile: false, hcProb: 0,
  filingStatus: "single", stateOfResidence: "FL", housingType: "none", spouse: { enabled: false },
};

describe("2026 tax figures come from the engine", () => {
  test.each(["FED_BRACKETS_2026_MFJ", "FED_BRACKETS_2026_SINGLE", "progTax", "idxB", "irmaaCost", "getRmdStartAge", "getStateBrackets"])(
    "App.jsx uses the engine's %s, not a copy", (name) => {
      expect(engine[name]).toBeDefined();
      expect(App[name]).toBe(engine[name]);
    });

  test("bracket ceilings are the tops of those tables", () => {
    for (const [status, table] of [["mfj", engine.FED_BRACKETS_2026_MFJ], ["single", engine.FED_BRACKETS_2026_SINGLE]]) {
      for (const b of table) expect(App.getBracketCeiling(String(Math.round(b.rate * 100)), status, 1)).toBe(b.hi);
    }
    expect(App.getBracketCeiling("24", "single", 1)).toBe(201_775);   // Rev. Proc. 2025-32
  });

  test.each([[64, null], [65, null], [70, 60], [70, 68]])("standard deduction at %s, spouse %s", (age, spouseAge) => {
    for (const status of ["single", "mfj"]) {
      expect(App.getStandardDeduction(age, status, 1.1, spouseAge)).toBe(stdDed(age, status === "mfj", 1.1, spouseAge));
    }
  });
});

describe("income pays every cost before savings do", () => {
  // $60k Social Security against $40k of living costs and $30k of rent: savings owe $10k.
  const p = {
    ...base, sp: 40_000, ssb: 60_000, ssPia: 60_000, ssAge: 67, housingType: "rent", annualRent: 30_000,
    gkFloor: 30_000, gkCeiling: 60_000, port: 500_000,
    accounts: [{ id: "a", name: "Roth", category: "roth", balance: 500_000 }],
  };
  test.each(LIVE_STRATEGIES.map((s) => s.id ?? s))("%s: the yearly table draws what the waterfall draws", (withdrawalStrategy) => {
    const { schedule, initWR } = App.simulateDeterministicWithStrategy({ ...p, withdrawalStrategy }, 2.5, withdrawalStrategy);
    expect(schedule[0].portfolioDraw).toBe(10_000);
    expect(buildWithdrawalWaterfall(p).smart.rows[0].needFromPort).toBe(10_000);
    expect(initWR).toBeCloseTo(0.02, 6);
  });

  test("the header's withdrawal rate is the same 2%, and spare income pays a one-off cost first", () => {
    expect(computeInitialWR(p)).toMatchObject({ steadyDraw: 10_000, initDrawEst: 10_000 });
    expect(computeInitialWR(p).steadyWRpct).toBeCloseTo(2, 6);
    const spare = { ...p, annualRent: 10_000, cashFlowEvents: [{ year: YEAR, amount: 15_000, inflate: false }] };
    expect(computeInitialWR(spare)).toMatchObject({ steadyDraw: 0, initDrawEst: 5_000 });
  });
});

describe("after the primary dies first, taxes and RMDs follow the survivor's age", () => {
  // Primary 70 dies at 72; the survivor is 15 years younger. No spending, no income and flat
  // returns, so the only thing that can move the balance is tax on an RMD.
  const p = {
    ...base, currentAge: 70, retireAge: 70, endAge: 80, dob: `${YEAR - 70}-01-01`, filingStatus: "mfj",
    sp: 0, ssb: 0, ssPia: 0, gkFloor: 0, gkCeiling: 0, withdrawalStrategy: "bengen", cashRealReturn: 0, taxableYieldPct: 0, port: 2_000_000,
    accounts: [{ id: "a", name: "IRA", category: "pretax", balance: 2_000_000 }],
    spouse: { enabled: true, dob: `${YEAR - 55}-01-01`, currentAge: 55, ssb: 0, ssPia: 0, ssAge: 70, deathAge: 72, firstToDie: "primary" },
  };
  const flat = Array.from({ length: 40 }, () => ({ stock: 0, bond: 0, infl: 0 }));
  const balances = (plan) => Object.fromEntries(App.runMC(plan, plan.endAge, 5, 42, false, flat).pcts.map((r) => [r.age, r.p50]));

  test("no RMD until the survivor is 75 (primary's clock 90), then one on the survivor's divisor", () => {
    const b = balances(p);
    expect(b[90]).toBe(2_000_000);   // balance entering the year the survivor turns 75
    const rmd = Math.round(2_000_000 / 24.6);   // IRS Uniform Lifetime Table, age 75
    const tax = App.calcYearTax(75, YEAR + 20, 0, 0, 0, rmd, 0, false, 0.025, "single", "FL").totalTax;
    expect(tax).toBeGreaterThan(0);
    expect(b[91]).toBe(Math.round(2_000_000 - tax));
  });

  test("the waterfall starts them in the same year, at the same amount", () => {
    const first = buildWithdrawalWaterfall(p).smart.rows.find((r) => r.rmd > 0);
    expect(first.age).toBe(90);
    const rows = buildWithdrawalWaterfall(p).smart.rows;
    const entering = rows[rows.findIndex((r) => r.age === 90) - 1].totalPort;
    expect(Math.abs(first.rmd - entering / 24.6)).toBeLessThan(1);
  });

  test("when the primary survives, RMDs keep the primary's own age", () => {
    const b = balances({ ...p, spouse: { ...p.spouse, deathAge: 57, firstToDie: "spouse" } });
    expect(b[73]).toBe(2_000_000);
    expect(b[74]).toBeLessThan(2_000_000);
  });
});

test("brokerage sold to pay conversion tax takes its share of the basis along", () => {
  // Half the brokerage account is gain. With flat returns and no inflation it must stay half, so every
  // year sells, converts and owes the same. A basis left too high makes each year's tax smaller.
  const p = {
    ...base, currentAge: 50, retireAge: 50, endAge: 56, inf: 0, sp: 100_000, ssb: 0, ssPia: 0, gkFloor: 0, gkCeiling: 0,
    withdrawalStrategy: "bengen", cashRealReturn: 0, taxableYieldPct: 0, taxableBasisPct: 50,
    rothConversionTarget: "24", port: 7_000_000,
    accounts: [{ id: "a", name: "IRA", category: "pretax", balance: 5_000_000 }, { id: "b", name: "Brokerage", category: "taxable", balance: 2_000_000 }],
  };
  const flat = Array.from({ length: 10 }, () => ({ stock: 0, bond: 0, infl: 0 }));
  const b = App.runMC(p, 56, 5, 42, false, flat).pcts.map((r) => r.p50);
  expect(b[2] - b[3]).toBeGreaterThan(100_000);
  expect(Math.abs((b[2] - b[3]) - (b[4] - b[5]))).toBeLessThan(5);
});
