import React, { act } from "react";
import { createRoot } from "react-dom/client";
import ScenarioTrio from "./forecast/ScenarioTrio";
import { runScenarios } from "./engine/scenarioRuns";
import { runMC } from "./App";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(node) {
  const el = document.createElement("div");
  const root = createRoot(el);
  act(() => { root.render(node); });
  return el;
}
const card = (el, id) => el.querySelector(`[data-scenario="${id}"]`).textContent;

test("each card shows its own run, in fraction-correct words", () => {
  const rates = { conservative: 41, base: 72, aggressive: 90 };
  const el = mount(<ScenarioTrio rows={Object.entries(rates).map(([id, ratePct]) => ({ id, ratePct }))} />);
  expect(card(el, "conservative")).toContain("Runs Out in 59 of 100");
  expect(card(el, "base")).toContain("Tight: 72 of 100");
  expect(card(el, "aggressive")).toContain("Lasts in 90 of 100 Runs");
});

test("before a run there are no numbers, and a schedule drops the spending claim", () => {
  const el = mount(<ScenarioTrio rows={null} hasSpendingSchedule />);
  expect(card(el, "base")).toContain("—");
  expect(card(el, "conservative")).not.toContain("spending +10%");
});

test("the real simulation orders the three: conservative <= base <= aggressive", () => {
  const p = {
    currentAge: 60, retireAge: 62, port: 900_000, sp: 60_000, ssAge: 67, ssb: 24_000, ssCola: 2.4,
    inf: 2.5, tax: true, filingStatus: "single", stateOfResidence: "FL", birthYear: 1966,
    preRetireEq: 70, postRetireEq: 60, withdrawalStrategy: "gk", gkFloor: 45_000, gkCeiling: 90_000,
    spouse: { enabled: false }, accounts: [{ id: "1", category: "pretax", balance: 900_000 }],
  };
  const [c, b, a] = runScenarios({
    baseParams: p, paths: 200, seed: 7,
    runner: (pp, paths, seed) => runMC(pp, 92, paths, seed, true),
  }).map((r) => r.ratePct);
  expect(c).toBeLessThan(b);
  expect(b).toBeLessThanOrEqual(a);
});
