import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { runMC } from "./App";
import PlanReview from "./forecast/PlanReview.jsx";
import { LEVERS, checkInputs, claimFactor, describeReview, reviewPlan, sizeOf, whereYouStand } from "./forecast/planReview.js";
import { IRMAA_2026 } from "./data/irmaa2026.js";
import { IRMAA_2027 } from "./data/irmaa2027.js";
import { LIMITS } from "./yearlyLimits.js";

const plan = (o = {}) => ({
  currentAge: 54, retireAge: 62, endAge: 90, dob: "1972-01-01", port: 1_000_000, sp: 60_000, gkFloor: 48_000, gkCeiling: 75_000, ssAge: 67, ssb: 30_000, inf: 2.5,
  preRetireEq: 80, postRetireEq: 60, withdrawalStrategy: "smart", filingStatus: "mfj", stateOfResidence: "Ohio",
  accounts: [{ id: "1", name: "a", category: "pretax", balance: 700_000 }, { id: "2", name: "b", category: "roth", balance: 300_000 }], ...o,
});
const bal = (n) => ({ port: n, accounts: [{ id: "1", name: "a", category: "pretax", balance: n }] });
// Failing, strong, incomplete, retired, single, long and short plans.
const PLANS = [
  {}, { sp: 40_000 }, { sp: 90_000 }, { sp: 140_000 }, bal(300_000), bal(3_000_000), bal(8_000_000), { ssb: 0 }, { ssAge: 62 }, { ssAge: 70 },
  { currentAge: 68, retireAge: 65, dob: "1958-01-01" }, { currentAge: 72, retireAge: 65, dob: "1954-01-01", ssAge: 70 }, { filingStatus: "single" }, { withdrawalStrategy: "gk" },
  { withdrawalStrategy: "vpw" }, { endAge: 100 }, { currentAge: 40, retireAge: 50, dob: "1986-01-01" }, { sp: 0 }, { retireAge: 57 }, { inf: 6, dob: "" },
].map(plan);
const simulate = (p, n, seed) => runMC(p, p.endAge, n, seed, true);

test("20 varied plans: every sentence is complete and every direction follows the simulator", async () => {
  for (const [i, p] of PLANS.entries()) {
    const r = await reviewPlan({ params: p, simulate, lifetimeTax: () => 0, paths: 40 });
    const { text, vars } = describeReview(r, p);
    const all = Object.values(text).join(" ");
    expect([i, /undefined|NaN|\{\{|Infinity/.test(all)]).toEqual([i, false]);
    for (const c of [...r.changes, ...(r.risk ? [r.risk] : [])]) {
      const lever = LEVERS.find((l) => l.id === c.id);
      if (lever) expect(c.after.rate).toBe(simulate(lever.apply(p), 40, 43).rate);
    }
    const less = r.changes.find((c) => c.id === "spend_less"), more = r.changes.find((c) => c.id === "spend_more");
    if (less) expect([i, less.after.rate >= more.after.rate]).toEqual([i, true]);
    if (r.risk) expect([i, r.risk.after.rate < r.base.rate || r.risk.after.end < r.base.end]).toEqual([i, true]);
  }
}, 60_000);

test("levers only appear when they are possible", () => {
  const ids = (p) => LEVERS.filter((l) => l.when(p)).map((l) => l.id);
  expect(ids(plan())).toEqual(["retire_later", "retire_sooner", "spend_less", "spend_more", "claim_70"]);
  expect(ids(plan({ currentAge: 68, retireAge: 65 }))).toEqual(["spend_less", "spend_more"]);
});

test("claiming at 70 pays 24% more than 67, and 62 pays 30% less", () => {
  expect(claimFactor(70, 1970)).toBeCloseTo(1.24, 6);
  expect(claimFactor(62, 1970)).toBeCloseTo(0.7, 6);
  expect(claimFactor(66, 1950)).toBe(1);
  expect(LEVERS.find((l) => l.id === "claim_70").apply(plan()).ssb).toBe(37_200);
});

test("size uses success rate for tight plans and ending balance for strong ones", () => {
  expect(sizeOf({ rate: 0.7, end: 1 }, { rate: 0.76, end: 1 }, false)).toBe("large");
  expect(sizeOf({ rate: 0.7, end: 1 }, { rate: 0.71, end: 1 }, false)).toBe("same");
  expect(sizeOf({ rate: 0.99, end: 100 }, { rate: 0.99, end: 108 }, true)).toBe("small");
});

test("affordable spending lasts in 85 of 100 runs", async () => {
  const p = plan(), r = await reviewPlan({ params: p, simulate, lifetimeTax: () => 0, paths: 100 }), k = r.spendable / p.sp;
  expect(simulate({ ...p, sp: r.spendable, gkFloor: p.gkFloor * k, gkCeiling: p.gkCeiling * k }, 100, 43).rate).toBeGreaterThanOrEqual(0.85);
});

test("input check puts missing entries first; a failing plan gets calm words", () => {
  const rows = checkInputs(plan({ ssb: 0 }), {});
  expect(rows[0].flag).toBeTruthy();
  expect(rows.find((r) => r.label === "Spouse Or Partner").flag).toMatch(/no spouse/);
  expect(whereYouStand({ rate: 0.5, N: 3000, medianExhaustAge: 81 }, plan()).join(" ")).toMatch(/around age 81.*licensed financial professional/);
  expect(whereYouStand({ rate: 0.9999, N: 3000 }, plan())[0]).toContain("99.9%");
});

test("the page shows no verdict until the reader confirms, and changes can be hidden", async () => {
  const fake = (p) => ({ rate: p.sp > 60_000 ? 0.7 : 0.8, term: { p50: 500_000 } });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div"), root = createRoot(host);
  const button = (label) => [...host.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
  const mc = { rate: 0.8, N: 3000, medianExhaustAge: 84 }, props = { params: plan(), simulate: fake, lifetimeTax: () => 1000, steps: {} };
  await act(async () => root.render(<PlanReview {...props} mc={mc} />));
  expect(host.textContent).not.toContain("Where You Stand");
  await act(async () => { button("Yes, This Looks Right").click(); await new Promise((r) => setTimeout(r, 500)); });
  expect(host.textContent).toContain("What Moves Your Plan");
  expect(host.textContent).not.toContain("Owner Preview");
  await act(async () => button("Not an option for me: Retire 1 Year Later").click());
  expect(host.textContent).not.toContain("Retire 1 Year Later");
  await act(async () => root.render(<PlanReview {...props} mc={mc} stale onRun={() => {}} />));
  expect(host.textContent).toContain("Your plan has changed since the last run.");
  await act(async () => root.unmount());
});

test("the limits table agrees with the IRMAA tables the engine uses", () => {
  const joint = LIMITS.find((g) => g.group === "Medicare").rows.find((r) => /Joint/.test(r.label));
  expect(joint.values.map((v) => Number(v.replace(/\D/g, "")))).toEqual([IRMAA_2026[0].m, IRMAA_2027[0].m]);
});
