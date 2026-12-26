import { computeOtherIncome } from "./engine/expenses.js";
import { buildWithdrawalWaterfall } from "./engine/buildWithdrawalWaterfall.js";
import { computeInitialWR } from "./engine/initialWR.js";
import { runMC, simulateDeterministicWithStrategy } from "./App";

const Y = new Date().getFullYear();
// The primary is 60 and dies at 75; the spouse is five years younger.
const plan = (pension, spouse) => ({
  currentAge: 60, retireAge: 60, endAge: 90, inf: 2.5, sp: 90_000, gkFloor: 60_000, gkCeiling: 120_000,
  ssAge: 67, ssb: 24_000, filingStatus: "mfj", stateOfResidence: "NJ", port: 900_000,
  spouse: { enabled: true, currentAge: 55, ssAge: 67, ssb: 0, deathAge: 75, firstToDie: "primary", ...spouse },
  otherIncomes: [{ id: "p", kind: "pension", annual: 40_000, startYear: Y, endYear: null, growthRate: 0, taxable: true, ...pension }],
  accounts: [{ id: "a", category: "pretax", name: "IRA", balance: 900_000 }],
});
const at = (p, yr) => computeOtherIncome(p.otherIncomes, yr, p);

test("the survivor's share starts the year the owner dies, and is taxed on that share", () => {
  for (const [pct, after] of [[undefined, 40_000], [null, 40_000], [100, 40_000], [75, 30_000], [50, 20_000], [0, 0]]) {
    const p = plan({ survivorPct: pct });
    expect(at(p, Y + 14)).toEqual({ total: 40_000, totalTaxable: 40_000 });
    expect(at(p, Y + 15)).toEqual({ total: after, totalTaxable: after });
  }
});

test("only the person who dies loses income, on that person's own age", () => {
  expect(at(plan({ survivorPct: 0, owner: "spouse" }), Y + 25).total).toBe(40_000);
  const spouseDies = plan({ survivorPct: 0, owner: "spouse" }, { firstToDie: "spouse" });
  expect(at(spouseDies, Y + 19).total).toBe(40_000);   // spouse turns 75 in 20 years
  expect(at(spouseDies, Y + 20).total).toBe(0);
});

test("a share outside 0 to 100 in an imported plan pays in full instead of breaking the numbers", () => {
  for (const pct of ["abc", "", -20, 150]) expect(at(plan({ survivorPct: pct }), Y + 15).total).toBe(40_000);
});

test("a birthday alone is enough to date the death", () => {
  const p = { ...plan({ survivorPct: 0 }), currentAge: undefined, dob: `${Y - 60}-01-01` };
  expect(at(p, Y + 15).total).toBe(0);
});

test("no modeled death leaves the income alone", () => {
  expect(at(plan({ survivorPct: 0 }, { enabled: false }), Y + 25).total).toBe(40_000);
  expect(at(plan({ survivorPct: 0 }, { deathAge: null }), Y + 25).total).toBe(40_000);
});

test("the withdrawal table and the deterministic run pay the same amount every year", () => {
  const p = plan({ survivorPct: 50 });
  const rows = buildWithdrawalWaterfall(p).smart.rows;
  expect(rows.find((r) => r.yr === Y + 14).otherIncome).toBe(40_000);
  expect(rows.find((r) => r.yr === Y + 15).otherIncome).toBe(20_000);
  const det = simulateDeterministicWithStrategy(p, 2.5, "gk").schedule;
  expect(det.length).toBeGreaterThan(15);
  det.forEach((d, i) => expect(d.OtherIncome).toBe(rows[i].otherIncome));
});

test("losing the pension lowers the Monte Carlo success rate", () => {
  const rate = (pct) => runMC(plan({ survivorPct: pct }), 90, 300).rate;
  expect(rate(0)).toBeLessThan(rate(100));
});

test("a death before retirement reaches the starting withdrawal rate", () => {
  const p = { ...plan({ survivorPct: 0 }, { deathAge: 62 }), retireAge: 65 };
  expect(computeInitialWR(p).otherIncAtRetire).toBe(0);
  const detWR = (pct) => simulateDeterministicWithStrategy({ ...p, otherIncomes: [{ ...p.otherIncomes[0], survivorPct: pct }] }, 2.5, "gk").initWR;
  expect(detWR(0)).toBeGreaterThan(detWR(100));
});
