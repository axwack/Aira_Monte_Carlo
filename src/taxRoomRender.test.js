/**
 * Tax Room (This Year) panel: renders, applies the income limit, and shows the
 * FAFSA aid cost. Rendered through react-dom/client like taxDetailsModal.test.js
 * (no @testing-library in this project).
 */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { RothLadder } from "./App";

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
  expect(container.textContent).toContain("Stop Income (AGI) At");

  const row = (label) => [...container.querySelectorAll("span")].find((s) => s.textContent.trim() === label).parentElement.querySelector("input");
  act(() => { setInput(row("Social Security Benefits Received"), 60_000); });
  act(() => { setInput(row("Other Income"), 30_000); });
  act(() => { setInput(row("Stop Income (AGI) At"), 100_000); });
  expect(container.textContent).toContain("Limited by your $100,000 income (AGI) limit.");
  const agi = Number(container.textContent.match(/income \(AGI\) \$([\d,]+)/)[1].replace(/,/g, ""));
  expect(agi).toBeLessThanOrEqual(100_000);
  expect(agi).toBeGreaterThan(99_000);

  const fafsa = [...container.querySelectorAll("label")].find((l) => l.textContent.includes("Child In College"));
  act(() => { fafsa.querySelector("input").click(); });
  expect(container.textContent).toMatch(/Estimated FAFSA aid cost for \d{4}-\d{2}: SAI \+\$/);

  act(() => { root.unmount(); });
  container.remove();
});
