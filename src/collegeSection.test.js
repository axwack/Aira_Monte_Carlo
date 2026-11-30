/** The College section the main report embeds renders on its own, with the break-even and lognormal range. */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { CollegeAnalysisBody } from "./forecast/CollegeReport";
import { buildCollegeAnalysis } from "./forecast/collegeAid";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const taxFor = (_y, inc, conv) => {
  const magi = (inc.wages || 0) + conv;
  return { magi, taxableIncome: magi, fedTax: 0.12 * magi, totalTax: 0.12 * magi };
};

test("CollegeAnalysisBody renders inside any page (no portal)", () => {
  const a = buildCollegeAnalysis({
    saved: { children: [{ name: "Chris", start: 2027, years: 4, coa: 5_000 }], income: { 2026: { wages: 140_000 } } },
    firstYear: 2026, taxFor, bracketTopFor: () => 160_000, mfj: true,
  });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => { root.render(<CollegeAnalysisBody {...a} firstYear={2026} currentAge={45} />); });
  expect(host.textContent).toContain("College Aid And Roth Conversion Analysis");
  expect(host.textContent).toMatch(/pays off if your tax rate later is above \d+\.\d%/);
  expect(host.textContent).toContain("Range Of Outcomes If The Tax Comes From Savings");
  expect(host.querySelector(".college-body")).not.toBeNull();
  act(() => root.unmount());
  host.remove();
});
