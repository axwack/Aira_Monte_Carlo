import React, { act } from "react";
import { createRoot } from "react-dom/client";
import PEERS from "./compare/peerData.json";
import CompareCard, { CompareBanner } from "./compare/CompareCard.jsx";
import CompareSection from "./compare/CompareSection.jsx";
import { compareToPeers, householdOf, peerNetWorth, rankIn, rankWords } from "./compare/compare.js";

const PLAN = {
  filingStatus: "mfj", retireAge: 62, preRetireEq: 60, postRetireEq: 40,
  accounts: [{ category: "pretax", balance: 400_000 }, { category: "roth", balance: 100_000 }, { category: "hsa", balance: 10_000 }, { category: "cash", balance: 40_000 }],
  properties: [{ value: 500_000, mortgage: 200_000 }],
};

const show = (el) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, text: host.textContent, done: () => act(() => root.unmount()) };
};

test("the table covers every age from 25 for couples and singles, in rising order", () => {
  expect(PEERS).toHaveLength(12);
  for (const g of PEERS) for (const cuts of [g.netWorth, g.retirement]) {
    expect(cuts).toHaveLength(19);
    expect([...cuts].sort((a, b) => a - b)).toEqual(cuts);
  }
  for (let age = 25; age <= 100; age++) for (const household of ["couple", "single"]) {
    expect(PEERS.filter((g) => g.household === household && age >= g.from && (g.to == null || age <= g.to))).toHaveLength(1);
  }
  // Checked by hand against the Fed's file, 2026-12-25: median net worth, ages 55 to 64.
  const mid = (h) => PEERS.find((g) => g.from === 55 && g.household === h).netWorth[9];
  expect([mid("couple"), mid("single")]).toEqual([915_550, 103_000]);
});

test("net worth is counted the way the survey counts it", () => {
  expect(peerNetWorth(PLAN)).toBe(850_000);
  expect(peerNetWorth({ ...PLAN, peers: { vehicles: 30_000, business: 100_000, otherDebt: 25_000 } })).toBe(955_000);
  expect(peerNetWorth({})).toBe(0);
});

test("ranks land where the table says and are only ever shown as a range", () => {
  const cuts = PEERS.find((g) => g.from === 55 && g.household === "couple").netWorth;
  expect(rankIn(cuts, cuts[9])).toBe(50);
  expect(rankIn(cuts, (cuts[9] + cuts[10]) / 2)).toBe(52.5);
  expect([rankIn(cuts, -1e9), rankIn(cuts, 1e9)]).toEqual([0, 100]);
  expect(rankWords(52.5, "x")).toBe("Ahead of roughly 50 to 60 of 100 x");
  expect(rankWords(9.9, "x")).toMatch(/fewer than 10/);
  expect(rankWords(90, "x")).toMatch(/more than 90/);
  // No retirement money on either side must not divide by zero.
  const single = PEERS.find((g) => g.from === 55 && g.household === "single").retirement;
  expect(rankIn(single, 1)).toBeCloseTo(50, 0);
});

test("household follows the filing status until the user chooses", () => {
  expect(householdOf(PLAN)).toBe("couple");
  expect(householdOf({ filingStatus: "single" })).toBe("single");
  expect(householdOf({ ...PLAN, peers: { household: "single" } })).toBe("single");
  expect(compareToPeers(PLAN, 57).retirement.yours).toBe(500_000);
  expect([compareToPeers(PLAN, 57).stocks.yours, compareToPeers(PLAN, 70).stocks.yours]).toEqual([60, 40]);
  expect(compareToPeers(PLAN, 24)).toBeNull();
});

test("the report page leads with the plan's own result and handles thin plans", () => {
  const r = show(<CompareSection plan={PLAN} age={57} rate={0.86} />);
  expect(r.text).toMatch(/lasts in 86 of 100.*Ahead of roughly/s);
  expect(r.text).toMatch(/You have not entered any/);
  r.done();
  const near = show(<CompareSection plan={PLAN} age={57} rate={0.997} />);
  expect(near.text).toMatch(/lasts in 99 of 100/);
  near.done();
  for (const [plan, age] of [[{}, 57], [PLAN, 20], [{ filingStatus: "single" }, 90]]) {
    const t = show(<CompareSection plan={plan} age={age} rate={0.5} />);
    expect(t.text).not.toMatch(/NaN|undefined|null|Infinity/);
    t.done();
  }
});

test("the ad names the price, never shows the user's own ranking, and opens the report", () => {
  const open = jest.fn();
  const a = show(<CompareBanner plan={PLAN} age={57} onOpenReport={open} />);
  expect(a.host.querySelector("h2").textContent).toBe("At 57, Are You Ahead Or Behind?");
  expect(a.text).toMatch(/See Where I Rank, \$9/);
  expect(a.text).not.toMatch(/Ahead of (fewer|more|roughly)|of 100/);
  expect(a.host.querySelectorAll("input, select")).toHaveLength(0);
  act(() => a.host.querySelector("button").click());
  expect(open).toHaveBeenCalledTimes(1);
  a.done();
  const young = show(<CompareBanner plan={PLAN} age={22} onOpenReport={open} />);
  expect(young.text).toBe("");               // no survey group under 25: do not advertise a page with no comparison
  young.done();
});

test("once the report is bought, the card collects the extra figures", () => {
  const open = jest.fn();
  const change = jest.fn();
  const b = show(<CompareCard plan={PLAN} onChange={change} canOpen onOpenReport={open} />);
  expect(b.host.querySelectorAll("input")).toHaveLength(3);
  b.done();
});
