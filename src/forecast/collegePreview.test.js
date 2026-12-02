/*
 * The College Pass dialog: it renders over the page with a real example figure
 * (not NaN, not $0), the price and the 12-month term, and it closes on Not Now
 * or Escape. It never reads the visitor's plan.
 */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import CollegePreview from "./CollegePreview";
import { saiIncreaseFromConversion } from "./fafsaSai.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(onClose) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(React.createElement(CollegePreview, { onClose })); });
  return () => { act(() => root.unmount()); container.remove(); };
}

test("shows a dialog with the example family's SAI rise, the price and the term", () => {
  const done = mount(() => {});
  const rise = saiIncreaseFromConversion(
    { income: 120000, fedTaxPaid: 9000, earned: 120000, mfj: true, familySize: 4, assets: 50000 }, 40000, 8800);
  expect(rise).toBeGreaterThan(0);
  const dialog = document.body.querySelector('[role="dialog"]');
  expect(dialog).not.toBeNull();
  const text = dialog.textContent;
  expect(text).toContain(`$${Math.round(rise).toLocaleString()}`);
  expect(text).toContain("Example Family, Not Yours");
  expect(text).toContain("Buy the College Pass, $29");
  expect(text).toContain("Good for 12 months from purchase");
  expect(text).not.toMatch(/NaN/);
  done();
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();
});

test("Not Now and Escape both close it", () => {
  const onClose = jest.fn();
  const done = mount(onClose);
  act(() => { [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Not Now").click(); });
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
  expect(onClose).toHaveBeenCalledTimes(2);
  done();
});
