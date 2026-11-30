/** College tab: hidden without ?college=1; with it, renders and prices a conversion. */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { RothLadder } from "./App";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const P = {
  currentAge: 50, retireAge: 54, endAge: 92, filingStatus: "mfj", stateOfResidence: "FL",
  inf: 2.5, rothConversionTarget: "fill_12", irmaaGuard: false, spouse: { enabled: false },
  withdrawalOrder: ["cash", "taxable", "pretax", "roth"],
  accounts: [{ id: "1", category: "pretax", balance: 800_000 }],
};

function mount() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<RothLadder params={P} onSaveConversionOverride={() => {}} />); });
  return { container, done: () => { act(() => root.unmount()); container.remove(); } };
}
const tabNamed = (c, name) => [...c.querySelectorAll("button")].find((b) => b.textContent.trim() === name);
function setInput(el, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(value));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

test("College tab stays hidden without the URL parameter", () => {
  window.history.pushState({}, "", "/");
  const m = mount();
  expect(tabNamed(m.container, "College*")).toBeUndefined();
  m.done();
});

test("with ?college=1 it lists the FAFSA tax years and prices a conversion", () => {
  window.history.pushState({}, "", "/?college=1");
  const m = mount();
  act(() => { tabNamed(m.container, "College*").click(); });
  const y = new Date().getFullYear() + 1;            // first fall defaults to next year
  expect(m.container.textContent).toContain(`Income from ${y + 2} on no longer counts for FAFSA.`);
  act(() => { setInput(m.container.querySelector(`input[aria-label="wages ${y - 2}"]`), 90_000); });
  act(() => { setInput(m.container.querySelector(`input[aria-label="conversion ${y - 2}"]`), 30_000); });
  expect(m.container.textContent).toMatch(/Converting \$30,000 in these years costs \$[\d,]+ in tax and \$[\d,]+ in aid/);
  expect(m.container.textContent).toContain("Paid Only*");
  m.done();
  window.history.pushState({}, "", "/");
});

test("parents' assets come from the profile's cash and taxable accounts, with an override", () => {
  window.history.pushState({}, "", "/?college=1");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const p = { ...P, accounts: [...P.accounts, { id: "2", category: "cash", balance: 20_000 }, { id: "3", category: "taxable", balance: 55_000 }] };
  act(() => { root.render(<RothLadder params={p} onSaveConversionOverride={() => {}} />); });
  act(() => { tabNamed(container, "College*").click(); });
  const assets = [...container.querySelectorAll("input")].find((i) => i.getAttribute("aria-label") === "Parents' Cash + Investments");
  expect(assets.value).toBe("75000");                  // cash + taxable, not the 800k pre-tax
  act(() => { setInput(assets, 10_000); });
  expect(container.textContent).toContain("Overridden");
  const reset = [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset To Profile");
  act(() => { reset.click(); });
  expect(assets.value).toBe("75000");
  const pricing = [...container.querySelectorAll("button")].find((b) => b.textContent === "See Pricing");
  act(() => { pricing.click(); });
  expect(document.body.textContent).toContain("College Pass: $29 for One Tax Year");
  act(() => root.unmount());
  container.remove();
  window.history.pushState({}, "", "/");
});
