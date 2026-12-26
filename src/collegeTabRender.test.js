/** College tab: everyone sees it; without the College Pass it is a preview. Renders, prices, saves. */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { RothLadder } from "./forecast/RothLadder";

// The real check pings /api/admin with the admin secret; stand in for its answer.
let mockOwner = false;
jest.mock("./billing/admin-panel.js", () => ({
  ...jest.requireActual("./billing/admin-panel.js"),
  useOwnerVerified: () => mockOwner,
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const P = {
  currentAge: 50, retireAge: 54, endAge: 92, filingStatus: "mfj", stateOfResidence: "FL",
  inf: 2.5, rothConversionTarget: "fill_12", irmaaGuard: false, spouse: { enabled: false },
  withdrawalOrder: ["cash", "taxable", "pretax", "roth"],
  accounts: [{ id: "1", category: "pretax", balance: 800_000 }],
};

function mount(params = P) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<RothLadder params={params} onSaveConversionOverride={() => {}} />); });
  return { container, done: () => { act(() => root.unmount()); container.remove(); } };
}
const addFirstChild = (c) => act(() => { [...c.querySelectorAll("button")].find((b) => b.textContent === "Add a child").click(); });
const tabNamed = (c, name) => [...c.querySelectorAll("button")].find((b) => b.textContent.trim() === name);
/** Income boxes live in the year's window: open it, use it, close it. */
function inYear(c, year, fn) {
  act(() => { c.querySelector(`#college-year-${year}`).click(); });
  const dialog = document.body.querySelector('[role="dialog"]');
  const out = fn(dialog);
  act(() => { [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Done").click(); });
  return out;
}
const setIncome = (c, k, year, v) => inYear(c, year, (d) => act(() => { setInput(d.querySelector(`input[aria-label="${k} ${year}"]`), v); }));
function setInput(el, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(value));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

test("without the College Pass the tab shows the preview and Buy, never the planner, even with the old URL flag", () => {
  mockOwner = false;
  window.history.pushState({}, "", "/?college=1");
  const m = mount();
  act(() => { tabNamed(m.container, "College Paid").click(); });
  const dialog = document.body.querySelector('[role="dialog"]');
  expect(dialog.textContent).toContain("Buy the College Pass, $29");
  expect(dialog.textContent).toContain("Example Family, Not Yours");
  expect(document.body.textContent).not.toContain("Children In College");
  act(() => { [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Not Now").click(); });
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();   // back to Tax Room
  m.done();
  window.history.pushState({}, "", "/");
});

test("for the owner it lists the FAFSA tax years and prices a conversion", () => {
  mockOwner = true;
  const m = mount();
  act(() => { tabNamed(m.container, "College Paid").click(); });
  addFirstChild(m.container);
  const y = new Date().getFullYear() + 1;            // the first child's first fall defaults to next year
  expect(m.container.textContent).toContain(`Income from ${y + 2} on no longer counts for FAFSA.`);
  setIncome(m.container, "wages", y - 2, 90_000);
  setIncome(m.container, "wages", y - 1, 30_000);   // no income, no suggestion
  act(() => { setInput(m.container.querySelector(`input[aria-label="conversion ${y - 2}"]`), 30_000); });
  expect(m.container.textContent).toMatch(/Converting \$30,000 in these years costs \$[\d,]+ in tax and \$[\d,]+ in aid/);
  expect(m.container.textContent).toMatch(/Worth converting if your tax rate\s+later is above \d+\.\d%/);
  act(() => { [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Print The Full Analysis").click(); });
  expect(document.body.textContent).toContain("College Aid And Roth Conversion Analysis");
  expect(document.body.textContent).toContain("Why Growth Alone Does Not Change The Answer");
  expect(document.body.textContent).toContain("Range Of Outcomes If The Tax Comes From Savings");
  act(() => { [...document.body.querySelectorAll(".college-print button")].find((b) => b.textContent === "Close").click(); });
  expect(document.body.querySelector(".college-print")).toBeNull();
  expect(m.container.textContent).not.toContain("Buy the College Pass");
  expect(m.container.textContent).toMatch(/Suggested: (convert \$[\d,]+ over these years|no conversion in these years)/);
  const use = [...m.container.querySelectorAll("button")].find((b) => b.textContent === "Use Suggested Conversions");
  act(() => { use.click(); });
  const suggested = m.container.querySelector(`input[aria-label="conversion ${y - 2}"]`).value;
  expect(Number(suggested)).toBeGreaterThanOrEqual(0);
  m.done();
  window.history.pushState({}, "", "/");
});

test("parents' assets come from the profile's cash and taxable accounts, with an override", () => {
  mockOwner = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const p = { ...P, accounts: [...P.accounts, { id: "2", category: "cash", balance: 20_000 }, { id: "3", category: "taxable", balance: 55_000 }] };
  act(() => { root.render(<RothLadder params={p} onSaveConversionOverride={() => {}} />); });
  act(() => { tabNamed(container, "College Paid").click(); });
  const assets = [...container.querySelectorAll("input")].find((i) => i.getAttribute("aria-label") === "Parents' Cash + Investments");
  expect(assets.value).toBe("75000");                  // cash + taxable, not the 800k pre-tax
  act(() => { setInput(assets, 10_000); });
  expect(container.textContent).toContain("Overridden");
  const reset = [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset To Profile");
  act(() => { reset.click(); });
  expect(assets.value).toBe("75000");
  const pricing = [...container.querySelectorAll("button")].find((b) => b.textContent === "Paid");
  act(() => { pricing.click(); });
  expect(document.body.textContent).toContain("College Pass: $29 for 12 Months");
  act(() => root.unmount());
  container.remove();
  window.history.pushState({}, "", "/");
});

test("College inputs save to the profile and come back on the next visit", () => {
  mockOwner = true;
  const saves = [];
  const onAssumptionChange = (k, v) => saves.push([k, v]);
  const render = (params) => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => { root.render(<RothLadder params={params} onSaveConversionOverride={() => {}} onAssumptionChange={onAssumptionChange} />); });
    act(() => { tabNamed(container, "College Paid").click(); });
    if (!params.college) addFirstChild(container);
    return { container, done: () => { act(() => root.unmount()); container.remove(); } };
  };
  const y = new Date().getFullYear() + 1;
  const a = render(P);
  act(() => { setInput(a.container.querySelector(`input[aria-label="conversion ${y - 2}"]`), 25_000); });
  const [key, saved] = saves.filter(([k]) => k === "college").pop();
  expect(key).toBe("college");
  expect(saved.income[y - 2].conversion).toBe(25_000);
  a.done();

  const b = render({ ...P, college: saved });
  expect(b.container.querySelector(`input[aria-label="conversion ${y - 2}"]`).value).toBe("25000");
  b.done();
  window.history.pushState({}, "", "/");
});

test("Lifetime Plan box: with Bracket Fill Off it says no conversions are planned, not that a schedule is recommended", () => {
  const off = mount({ ...P, rothConversionTarget: "off" });
  expect(off.container.textContent).toContain("No conversions are planned");
  expect(off.container.textContent).not.toContain("multi-year conversion schedule is recommended");
  off.done();
  const on = mount();
  expect(on.container.textContent).not.toContain("No conversions are planned");
  expect(on.container.textContent).toContain("Lifetime Plan:");
  act(() => { [...on.container.querySelectorAll('[role="button"]')].find((b) => b.textContent === "See The Schedule").click(); });
  const dialog = document.querySelector('[role="dialog"]');
  const money = (e) => Number(e.textContent.replace(/[^0-9]/g, ""));
  const rows = [...dialog.querySelectorAll("tbody tr")].map((r) => money(r.lastChild));
  expect(rows.length).toBeGreaterThan(0);
  expect(money(dialog.querySelector("tfoot td"))).toBe(rows.reduce((t, n) => t + n, 0));   // every year is listed
  act(() => { dialog.querySelector('[aria-label="Close"]').click(); });
  act(() => { [...on.container.querySelectorAll("button")].find((b) => b.textContent === "Tax Room").click(); });
  expect(on.container.textContent).not.toContain("Lifetime Plan:");   // only on Conversion Plan
  on.done();
});

test("Lifetime Plan window: a first year pinned to $0 is never described as the room to convert", () => {
  const y = new Date().getFullYear();
  const m = mount({ ...P, conversionOverrides: [{ year: y + Math.max(0, P.retireAge - P.currentAge), amount: 0 }] });
  act(() => { [...m.container.querySelectorAll('[role="button"]')].find((b) => b.textContent === "See The Schedule").click(); });
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog.textContent).toContain("recommended because");
  expect(dialog.textContent).not.toMatch(/\$0(?![\d,.])/);
  act(() => { dialog.querySelector('[aria-label="Close"]').click(); });
  m.done();
});

test("Children: a first visit shows only an Add link; every child has Delete, including the last one", () => {
  mockOwner = true;
  const m = mount();
  act(() => { tabNamed(m.container, "College Paid").click(); });
  expect(m.container.textContent).toContain("No children entered yet.");
  expect(m.container.querySelector('input[aria-label="Child name"]')).toBeNull();
  addFirstChild(m.container);
  expect(m.container.querySelectorAll('input[aria-label="Child name"]').length).toBe(1);
  act(() => { m.container.querySelector('button[aria-label="Delete Child 1"]').click(); });
  expect(m.container.querySelector('input[aria-label="Child name"]')).toBeNull();
  expect(m.container.textContent).toContain("No children entered yet.");
  m.done();
  window.history.pushState({}, "", "/");
});

test("College income: Tax Room first, then plan wages until retirement; no $0 suggestion; Reset undoes typing", () => {
  mockOwner = true;
  const y = new Date().getFullYear();
  const zeros = { wages: 0, other: 0, gains: 0, conversion: 0 };
  const college = {
    children: [{ name: "Chris", start: y + 1, years: 4, coa: 40_000 }], household: { familySize: 4, businessNetWorth: 0 },
    income: Object.fromEntries([y - 1, y, y + 1, y + 2].map((k) => [k, zeros])),
  };
  const taxRoom = { byYear: { [y]: { w2: 70_000, ss: 0, rental: 8_000, other: 12_000 }, [y + 1]: { w2: 0, ss: 0, rental: 0, other: 0 } } };
  const open = (extra) => { const m = mount({ ...P, retireAge: 52, college, ...extra }); act(() => { tabNamed(m.container, "College Paid").click(); }); return m; };
  const val = (m, k, yr) => inYear(m.container, yr, (d) => d.querySelector(`input[aria-label="${k} ${yr}"]`).value);
  const text = (m, yr) => inYear(m.container, yr, (d) => d.textContent);

  const m = open({ taxRoom, currentWages: 85_000 });
  expect([val(m, "wages", y), val(m, "other", y)]).toEqual(["70000", "20000"]);
  expect(val(m, "wages", y + 1)).toBe("85000");             // Tax Room zeros fall through to plan wages
  expect(val(m, "wages", y + 2)).toBe("0");                 // retired by then
  expect(val(m, "wages", y - 1)).toBe("0");                 // today's wages are not assumed for a past year
  expect(m.container.textContent).toContain(`No income found for ${y - 1}, ${y + 2}`);
  expect(text(m, y + 1)).toContain("Plan Wages");
  act(() => { setInput(m.container.querySelector(`input[aria-label="conversion ${y}"]`), 5_000); });
  expect(inYear(m.container, y, (d) => d.querySelector(`button[aria-label="Reset ${y} income"]`))).toBeNull();   // still follows Tax Room
  setIncome(m.container, "wages", y + 1, 0);
  expect(val(m, "wages", y + 1)).toBe("0");
  expect(m.container.textContent).toContain(`Income is set to $0 for ${y + 1}`);
  inYear(m.container, y + 1, (d) => act(() => { d.querySelector(`button[aria-label="Reset ${y + 1} income"]`).click(); }));
  expect(val(m, "wages", y + 1)).toBe("85000");
  m.done();

  const none = open({});
  expect(none.container.textContent).toContain(`Add your ${y} income to see a suggestion.`);
  expect(none.container.textContent).not.toMatch(/Suggested: convert/);
  none.done();
});

test("an income box accepts a loss and does not wipe a half-typed minus sign", () => {
  mockOwner = true;
  const { container, done } = mount();
  act(() => tabNamed(container, "College Paid").click());
  addFirstChild(container);
  act(() => container.querySelector('[id^="college-year-"]').click());
  const dialog = document.body.querySelector('[role="dialog"]');
  const box = () => dialog.querySelector('input[aria-label^="other "]');
  const type = (v) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(box(), v);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
  type("5");
  type("");                                  // what the browser reports for a lone "-"
  expect(box().value).toBe("");
  type("-17000");
  expect(box().value).toBe("-17000");
  expect(box().getAttribute("min")).toBeNull();
  expect(dialog.querySelector('input[aria-label^="wages "]').getAttribute("min")).toBe("0");
  done();
  mockOwner = false;
});

test("the year window shows how the income becomes the SAI, moves between years and hands focus back", () => {
  mockOwner = true;
  const y = new Date().getFullYear();
  const college = {
    children: [{ name: "Kid", start: y + 1, years: 2, coa: 90_000 }], household: { familySize: 4, businessNetWorth: 0, benefits: true },
    income: { [y - 1]: { wages: 40_000, other: 0, gains: 0, conversion: 80_000, fedTax: 7_000, typed: true } },
  };
  const { container, done } = mount({ ...P, college });
  act(() => tabNamed(container, "College Paid").click());
  act(() => container.querySelector(`#college-year-${y - 1}`).click());
  const dialog = () => document.body.querySelector('[role="dialog"]');
  // 120,000 - (7,000 + 3,060 + 46,590 + 5,200) = 58,150, then the rate table: 18,235 (worked by hand in collegeAid.test.js)
  for (const part of ["Kid's SAI is $18,235.", "Without the conversion it would be", "Payroll Tax Allowance-$3,060", "Income FAFSA Counts$58,150", "Skipped because of the federal benefit"]) {
    expect(dialog().textContent).toContain(part);
  }
  const fedTax = () => dialog().querySelector(`input[aria-label="fedTax ${y - 1}"]`);
  act(() => setInput(fedTax(), 0));
  expect(fedTax()).not.toBeNull();            // clearing a rarely used box must not hide it
  act(() => [...dialog().querySelectorAll("button")].find((b) => b.textContent === `Next Year (${y})`).click());
  expect(dialog().textContent).toContain(`No income is entered for ${y}`);
  act(() => [...dialog().querySelectorAll("button")].find((b) => b.textContent === "Done").click());
  expect(dialog()).toBeNull();
  expect(document.activeElement.id).toBe(`college-year-${y}`);
  done();
  mockOwner = false;
});
