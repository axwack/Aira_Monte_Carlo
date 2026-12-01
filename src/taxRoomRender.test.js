/**
 * Tax Room (This Year) panel: renders, applies the income limit, and shows the
 * FAFSA aid cost. Rendered through react-dom/client like taxDetailsModal.test.js
 * (no @testing-library in this project).
 */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { RothLadder } from "./forecast/RothLadder";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const P = {
  currentAge: 64, retireAge: 64, endAge: 92, filingStatus: "mfj", stateOfResidence: "FL",
  inf: 2.5, rothConversionTarget: "fill_22", irmaaGuard: true, spouse: { enabled: false },
  withdrawalOrder: ["cash", "taxable", "pretax", "roth"],
  accounts: [{ id: "1", category: "pretax", balance: 1_500_000 }, { id: "2", category: "cash", balance: 0 }],
};

function setInput(el, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(el, String(value));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

test("Tax Room renders, stops at the income limit, and shows the FAFSA aid cost", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<RothLadder params={P} onSaveConversionOverride={() => {}} />); });

  const tab = [...container.querySelectorAll("button")].find((b) => b.textContent.trim() === "Tax Room");
  act(() => { tab.click(); });
  expect(container.textContent).toContain("Stop At Income (AGI)");
  expect(container.textContent).toContain("Stop At Top Of Bracket");

  const row = (label) => [...container.querySelectorAll("span")].find((s) => s.textContent.trim().startsWith(label)).parentElement.querySelector("input");
  act(() => { setInput(row("Social Security Benefits Received"), 60_000); });
  act(() => { setInput(row("Other Income"), 30_000); });
  act(() => { setInput(row("Stop At Income (AGI)"), 100_000); });
  expect(container.textContent).toContain("Limited by your $100,000 income (AGI) limit.");
  const agi = Number(container.textContent.match(/income \(AGI\) \$([\d,]+)/)[1].replace(/,/g, ""));
  expect(agi).toBeLessThanOrEqual(100_000);
  expect(agi).toBeGreaterThan(99_000);

  const fafsa = [...container.querySelectorAll("label")].find((l) => l.textContent.includes("Child In College"));
  act(() => { fafsa.querySelector("input").click(); });
  expect(container.textContent).toMatch(/Estimated FAFSA aid cost for \d{4}-\d{2}: SAI \+\$/);
  expect(container.textContent).toMatch(/up to \$[\d,]+ less need-based aid/);
  act(() => { [...container.querySelectorAll("button")].find((b) => b.textContent === "How The Student Aid Index Works").click(); });
  expect(document.body.textContent).toContain("SAI Is Not Aid");
  act(() => { [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes("Back to Plan")).click(); });
  // FAFSA assets default to the profile's cash + taxable accounts (none here: only pre-tax).
  expect(row("Parents' Cash + Investments").value).toBe("0");
  expect(container.textContent).toContain("From your profile's cash and taxable accounts");

  act(() => { root.unmount(); });
  container.remove();
});

test("Tax Room FAFSA assets fill in from the profile's cash and taxable accounts, with an override", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const p = { ...P, accounts: [...P.accounts, { id: "3", category: "cash", balance: 46_603 }, { id: "4", category: "taxable", balance: 300_000 }] };
  act(() => { root.render(<RothLadder params={p} onSaveConversionOverride={() => {}} />); });
  act(() => { [...container.querySelectorAll("button")].find((b) => b.textContent.trim() === "Tax Room").click(); });
  act(() => { [...container.querySelectorAll("label")].find((l) => l.textContent.includes("Child In College")).querySelector("input").click(); });
  const row = (label) => [...container.querySelectorAll("span")].find((s) => s.textContent.trim().startsWith(label)).parentElement.querySelector("input");
  expect(row("Parents' Cash + Investments").value).toBe("346603");
  act(() => { setInput(row("Parents' Cash + Investments"), 10_000); });
  expect(container.textContent).toContain("Overridden");
  act(() => { [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset To Profile").click(); });
  expect(row("Parents' Cash + Investments").value).toBe("346603");
  act(() => { root.unmount(); });
  container.remove();
});

test("Tax Room entries save to the profile as you type and come back on reload", () => {
  const saves = [];
  const render = (params) => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => { root.render(<RothLadder params={params} onSaveConversionOverride={() => {}} onAssumptionChange={(k, v) => saves.push([k, v])} />); });
    act(() => { [...container.querySelectorAll("button")].find((b) => b.textContent.trim() === "Tax Room").click(); });
    const row = (label) => [...container.querySelectorAll("span")].find((s) => s.textContent.trim().startsWith(label)).parentElement.querySelector("input");
    return { container, row, done: () => { act(() => root.unmount()); container.remove(); } };
  };
  const a = render(P);
  act(() => { setInput(a.row("W-2 Wages (Gross, Box 1)"), 76_905); });
  const saved = saves.filter(([k]) => k === "taxRoom").pop()[1];
  expect(saved.byYear[saved.year].w2).toBe(76_905);
  a.done();

  const b = render({ ...P, taxRoom: saved });
  expect(b.row("W-2 Wages (Gross, Box 1)").value).toBe("76905");
  b.done();
});
