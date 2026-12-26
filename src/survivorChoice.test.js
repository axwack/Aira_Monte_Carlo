import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { needsSurvivorChoice, missingSurvivorChoice, incomesAfterDeath, spouseDiesOnDayOne } from "./survivorChoice.js";
import { runMC, OtherIncomeCard, convertPension, StressScenarioGrid } from "./App";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const Y = new Date().getFullYear();
// The primary is 60 and dies at 75, fifteen years from now.
const plan = (spouse) => ({ currentAge: 60, spouse: { enabled: true, currentAge: 60, deathAge: 75, firstToDie: "primary", ...spouse } });
const mine = { annual: 40000, owner: "primary" };

let root, box;
const mount = (el) => { box = document.createElement("div"); document.body.appendChild(box); root = createRoot(box); act(() => root.render(el)); return box; };
afterEach(() => { if (root) act(() => root.unmount()); box?.remove(); root = box = null; });

test("asks for the share only when the modeled death is the owner's", () => {
  expect(needsSurvivorChoice(mine, plan())).toBe("share");
  expect(needsSurvivorChoice(mine, plan({ firstToDie: "spouse" }))).toBe(null);
  expect(needsSurvivorChoice({ ...mine, owner: "spouse" }, plan({ firstToDie: undefined }))).toBe("share");
});

test("asks whose income it is when nobody has said, unless the survivor keeps all of it", () => {
  expect(needsSurvivorChoice({ annual: 40000 }, plan({ firstToDie: "spouse" }))).toBe("owner");
  expect(needsSurvivorChoice({ annual: 40000, survivorPct: 0 }, plan())).toBe("owner");
  expect(needsSurvivorChoice({ annual: 40000, survivorPct: 100 }, plan())).toBe(null);
});

test("stays quiet once answered, without a modeled death, and for income that ends before it", () => {
  expect(needsSurvivorChoice({ ...mine, survivorPct: 0 }, plan())).toBe(null);
  expect(needsSurvivorChoice(mine, plan({ enabled: false }))).toBe(null);
  expect(needsSurvivorChoice(mine, plan({ deathAge: null }))).toBe(null);
  expect(needsSurvivorChoice({ ...mine, annual: 0 }, plan())).toBe(null);
  expect(needsSurvivorChoice({ ...mine, endYear: Y + 14 }, plan())).toBe(null);
  expect(needsSurvivorChoice({ ...mine, endYear: Y + 15 }, plan())).toBe("share");
});

test("incomes after a death: only the dead person's shrink, fixed raises included", () => {
  const list = [{ ...mine, survivorPct: 0 }, { annual: 20000, growthAmount: 600, owner: "spouse", survivorPct: 50 }, { annual: 5000, owner: "spouse" }];
  expect(incomesAfterDeath(list, "spouse").map((i) => [i.annual, i.growthAmount])).toEqual([[40000, undefined], [10000, 300], [5000, 0]]);
  expect(missingSurvivorChoice(list[2], "spouse")).toBe("share");
});

test("the income card shows the note and can clear it", () => {
  const onChange = jest.fn();
  const el = mount(<OtherIncomeCard inc={{ id: "p", name: "Pension", ...mine }} plan={plan()} onChange={onChange} onRemove={() => {}} />);
  expect(el.querySelector('[role="note"]').textContent).toMatch(/set Survivor Keeps/);
  act(() => { el.querySelector("input").focus(); });
  const [owner, share] = [...el.querySelectorAll("select")].slice(-2);
  expect(owner.value).toBe("primary");
  act(() => { share.value = "0"; share.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ survivorPct: 0 }));
});

test("switching a pension to a lump sum and back keeps both answers", () => {
  let values = { otherIncomes: [{ id: "p", kind: "pension", name: "P", annual: 40000, startYear: Y, owner: "spouse", survivorPct: 50 }], cashFlowEvents: [] };
  const set = (key, v) => { values = { ...values, [key]: v }; };
  convertPension(values, set, values.otherIncomes[0], "monthly", "lump");
  convertPension(values, set, values.cashFlowEvents[0], "lump", "monthly");
  expect(values.otherIncomes[0]).toMatchObject({ annual: 40000, owner: "spouse", survivorPct: 50 });
  expect(values.cashFlowEvents).toEqual([]);
});

const couple = (inc) => ({
  currentAge: 60, retireAge: 60, endAge: 90, inf: 2.5, sp: 90_000, gkFloor: 60_000, gkCeiling: 120_000,
  ssAge: 67, ssb: 24_000, filingStatus: "mfj", stateOfResidence: "NJ", port: 900_000,
  spouse: { enabled: true, currentAge: 55, ssAge: 67, ssb: 0, deathAge: null, firstToDie: "spouse" },
  otherIncomes: [{ id: "p", kind: "pension", annual: 40_000, startYear: Y, growthRate: 0, taxable: true, ...inc }],
  accounts: [{ id: "a", category: "pretax", name: "IRA", balance: 900_000 }],
});

test("the spouse stress test loses the spouse's pension", () => {
  const rate = (pct) => runMC(spouseDiesOnDayOne(couple({ owner: "spouse", survivorPct: pct })), 90, 300).rate;
  expect(rate(100) - rate(0)).toBeGreaterThan(0.2);
});

test("the stress card counts the incomes nobody has answered for", () => {
  const grid = (inc) => { const el = mount(<StressScenarioGrid p={couple(inc)} baseRate={0.9} fmtPct={(v) => `${v}`} onSeqResult={() => {}} />);
    if (!/Spouse passes early/i.test(el.textContent)) act(() => { el.querySelector("button").click(); });
    const text = el.textContent; act(() => root.unmount()); root = null; el.remove(); return text; };
  expect(grid({})).toMatch(/1 income entry has no survivor choice and pays 100%/);
  expect(grid({ owner: "spouse", survivorPct: 50 })).not.toMatch(/no survivor choice/);
});
