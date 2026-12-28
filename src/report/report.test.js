/**
 * PrintReport smoke tests — pure render-to-string checks (no RTL in this repo,
 * see banner.test.js / computations.test.js for the established convention of
 * either source-text checks or lightweight rendering). react-dom/server's
 * renderToStaticMarkup gives a synchronous, dependency-free way to render the
 * component tree and assert on the resulting HTML string.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PrintReport, { formatMoney, IS_PLACEHOLDER, LifetimeTaxSection } from "./PrintReport";

// The real printable report is not part of the public repository (REQUIREMENTS §20):
// what ships here is a placeholder with the same export shape, so `npm run build`
// stays green for anyone who clones this. These assertions describe the PAID
// report's content, so against the placeholder they would fail for an expected,
// by-design reason — and a suite that is permanently red for a non-bug trains you
// to stop reading it. Skip instead, loudly, and run in full wherever the private
// implementation is present (it does not export IS_PLACEHOLDER).
const describeReport = IS_PLACEHOLDER ? describe.skip : describe;

if (IS_PLACEHOLDER) {
  // eslint-disable-next-line no-console
  console.warn(
    "[report.test] SKIPPED: src/report/PrintReport.jsx is the public placeholder, " +
    "not the real report. If you expected the paid report here, the private file is " +
    "missing from this working copy — restore it before deploying, or the deploy " +
    "ships the placeholder to paying customers. See REQUIREMENTS §20."
  );
}

const BASE_PARAMS = {
  name: "Jane Retiree",
  dob: "1966-01-01",
  currentAge: 60,
  retireAge: 62,
  endAge: 90,
  ssAge: 67,
  ssb: 30_000,
  ssCola: 2.4,
  inf: 2.5,
  preRetireEq: 91,
  postRetireEq: 70,
  cashRealReturn: 3.0,
  taxableBasisPct: 70,
  filingStatus: "mfj",
  stateOfResidence: "NJ",
  twoHousehold: false,
  withdrawalStrategy: "smart",
  withdrawalBracketTarget: "22",
  irmaaGuard: false,
  rothEmergencyReserve: 0,
  rothConversionTarget: "off",
  conversionOverrides: [],
  accounts: [
    { id: "1", category: "pretax", name: "401k", balance: 1_200_000 },
    { id: "2", category: "roth", name: "Roth", balance: 300_000 },
    { id: "3", category: "taxable", name: "Brokerage", balance: 200_000 },
    { id: "4", category: "cash", name: "Cash", balance: 50_000 },
  ],
  sp: 80_000,
};

const BASE_MC = {
  rate: 0.87,
  N: 3000,
  medR: 1_750_000,
  term: { p10: 500_000, p25: 900_000, p50: 1_500_000, p75: 2_200_000, p90: 3_100_000 },
  pcts: [
    { age: 62, p10: 1_000_000, p25: 1_200_000, p50: 1_500_000, p75: 1_800_000, p90: 2_100_000, alive: 1.0 },
    { age: 63, p10: 950_000, p25: 1_180_000, p50: 1_520_000, p75: 1_850_000, p90: 2_150_000, alive: 0.99 },
  ],
};

const BASE_STRESS = { rate: 0.74, N: 2000 };

describeReport("Lifetime tax verdict", () => {
  // The report used to print `saves an estimated ${taxSavings}` with taxSavings
  // = naive - smart, so an order that cost MORE rendered as "saves -$1,303".
  const base = {
    lifetimeTaxSmart: 100_000,
    lifetimeTaxNaive: 98_697,
    taxSavings: -1_303,
    finalRothSmart: 300_000,
    finalRothNaive: 280_000,
    irmaaYearsTriggered: 2,
  };
  const html = (summary) => renderToStaticMarkup(<LifetimeTaxSection summary={summary} />);

  test("a negative gap reads as a cost, never as a signed saving", () => {
    const out = html(base);
    expect(out).not.toMatch(/saves/i);
    expect(out).not.toContain("-$1,303");
    expect(out).toMatch(/\$1,303 more lifetime tax/);
  });

  test("a gap under 1% of the bill is called a wash, either direction", () => {
    expect(html({ ...base, taxSavings: 500 })).toMatch(/are a wash/);
    expect(html({ ...base, taxSavings: -500 })).toMatch(/are a wash/);
    expect(html({ ...base, taxSavings: 0 })).toMatch(/pay the same lifetime tax/);
  });

  test("a real saving is stated as one", () => {
    const out = html({ ...base, lifetimeTaxSmart: 80_000, taxSavings: 18_697 });
    expect(out).toMatch(/\$18,697 less lifetime tax/);
  });

  test("shows the two numbers that say why the order matters", () => {
    const out = html(base);
    expect(out).toContain("Roth Left At The End, This Order");
    expect(out).toContain("$300,000");
    expect(out).toContain("$280,000");
    expect(out).toContain("Years On The Medicare Surcharge");
  });
});

describeReport("PrintReport", () => {
  test("renders without crashing given a minimal params+mc fixture", () => {
    const html = renderToStaticMarkup(
      <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
    );
    expect(typeof html).toBe("string");
    expect(html.length).toBeGreaterThan(0);
  });

  test("contains key strings", () => {
    const html = renderToStaticMarkup(
      <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
    );
    expect(html).toMatch(/Retirement Plan Report/);
    expect(html).toMatch(/Assumptions/);
    expect(html).toMatch(/Success Rate To Plan Age|Will The Money Last/);
  });

  test("formats a known dollar amount with commas", () => {
    expect(formatMoney(1_234_567)).toBe("$1,234,567");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(-2_500)).toBe("-$2,500");
  });

  test("omits the Roth conversion section when no conversions exist", () => {
    const html = renderToStaticMarkup(
      <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
    );
    expect(html).not.toMatch(/Roth Conversion Plan/);
  });

  test("includes the Roth conversion section when conversions exist", () => {
    const paramsWithConversion = {
      ...BASE_PARAMS,
      rothConversionTarget: "22",
    };
    const html = renderToStaticMarkup(
      <PrintReport params={paramsWithConversion} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
    );
    expect(html).toMatch(/Roth Conversion Plan/);
  });

  describe("college section (built by App.jsx, rendered here as-is)", () => {
    test("renders it between Lifetime Tax and the disclaimer", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0"
          collegeSection={<div>College Probe</div>} />
      );
      expect(html).toContain("College Probe");
      expect(html).toContain('class="pr-college"');
      // It starts on its own page in print, so it must not also carry the
      // `pr-section` "keep it whole" class, which fights a forced break.
      expect(html).not.toContain('class="pr-college pr-section"');
      expect(html).toMatch(/\.pr-college \{[^}]*break-before: page/);
      expect(html.indexOf("College Probe")).toBeGreaterThan(html.indexOf("Lifetime Tax Summary"));
      expect(html.indexOf("College Probe")).toBeLessThan(html.indexOf("Not Financial Advice"));
    });

    test("locked mode never prints it", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0"
          locked={true} collegeSection={<div>College Probe</div>} />
      );
      expect(html).not.toContain("College Probe");
    });

    test("absent by default — the report is unchanged for everyone else", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
      );
      // The class name still appears in PRINT_CSS; assert the ELEMENT is absent.
      expect(html).not.toContain('class="pr-college"');
    });
  });

  describe("locked mode (credit paywall)", () => {
    test("default (no `locked` prop) behaves exactly as before — Print button present, no unlock card", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" />
      );
      expect(html).toMatch(/Print \/ Save As PDF/);
      expect(html).not.toMatch(/Printable Report/);
    });

    test("locked=false explicitly — Print button present, no unlock card", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={false} />
      );
      expect(html).toMatch(/Print \/ Save As PDF/);
      expect(html).not.toMatch(/Printable Report/);
    });

    test("locked=true — Print button absent, unlock card present", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={true} />
      );
      expect(html).not.toMatch(/Print \/ Save As PDF/);
      expect(html).toMatch(/Printable Report/);
      // Sold as a product now: a dollar price leads, the credit route is the
      // secondary offer. Charging credits for a document that burns zero tokens
      // priced it in a currency that means AI usage.
      expect(html).toMatch(/\$9\.00/);
      expect(html).toMatch(/Buy the report/);
      expect(html).toMatch(/no expiry/);
    });

    // The paywall used to render every section and merely add a `pr-blurred`
    // CSS class, so deleting one class in devtools revealed the whole report.
    // Since every figure is computed client-side, withholding the MARKUP is the
    // only gate that actually holds. These assert exactly that.
    //
    // NOTE: don't assert on /pr-blurred/ — PRINT_CSS is rendered inline in a
    // <style> block, so that string is always present regardless of the class
    // actually applied. The original test matched the stylesheet, not the DOM,
    // and so could never have failed.
    // Matched as <h2> specifically: the teaser intentionally NAMES these
    // sections to sell the unlock, so bare-text matching would hit the teaser's
    // own labels. Only a real rendered section emits the <h2>.
    const PAID_HEADINGS = [
      /<h2>Will The Money Last\?/,
      /<h2>Stress Test/,
      /<h2>Withdrawal Schedule/,
      /<h2>Lifetime Tax Summary/,
    ];

    test("locked=true withholds the paid section markup entirely", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={{ ...BASE_PARAMS, rothConversionTarget: "22" }} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={true} />
      );
      for (const heading of PAID_HEADINGS) expect(html).not.toMatch(heading);
      expect(html).not.toMatch(/<h2>Roth Conversion Plan/);
    });

    test("locked=true does not leak the headline success rate", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={{ ...BASE_MC, rate: 0.873 }} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={true} />
      );
      expect(html).not.toMatch(/87\.3/);
    });

    test("locked=true still shows the cover, the user's own assumptions, and the teaser", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={true} />
      );
      // Nothing is withheld by showing the user their own inputs, and it makes
      // the preview read as a real document rather than an error state.
      expect(html).toMatch(/Retirement Plan Report/);
      expect(html).toMatch(/Assumptions/);
      expect(html).toMatch(/Included In The Full Report/);
      expect(html).toMatch(/Disclaimer/);
    });

    test("unlocking restores every paid section", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={{ ...BASE_PARAMS, rothConversionTarget: "22" }} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={false} />
      );
      for (const heading of PAID_HEADINGS) expect(html).toMatch(heading);
      expect(html).toMatch(/<h2>Roth Conversion Plan/);
      expect(html).not.toMatch(/Included In The Full Report/);
    });

    test("locked=true still renders the Close button", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={true} />
      );
      expect(html).toMatch(/Close/);
    });

    // REGRESSION (v1.2.115): print produced a completely blank page.
    // PRINT_CSS hides the rest of the SPA with `body * { display: none }`, but
    // `body *` also matches #root — the overlay's own ancestor — and
    // `display:revert` on a descendant cannot resurrect a subtree whose
    // ancestor is display:none. The stylesheet hid the report it was trying to
    // reveal. Verified against real Chrome: without the restore below the
    // printed PDF is 1 empty page; with it, the full report paginates.
    //
    // Asserted on the stylesheet text (not the DOM) deliberately — jsdom does
    // not evaluate @media print, so the rendered markup cannot show this. The
    // ordering assertion is the part that matters: the restore MUST come after
    // the blanket hide or the cascade drops it again.
    test("print CSS restores the overlay's ancestor chain after hiding the app", () => {
      const html = renderToStaticMarkup(
        <PrintReport params={BASE_PARAMS} mc={BASE_MC} stress={BASE_STRESS} rmdAge={75} buildTag="[test] v0.0.0.0" locked={false} />
      );
      const hideAt    = html.indexOf("body * { display: none !important; }");
      const rootAt    = html.indexOf("#root { display: revert !important; }");
      const hasAt     = html.indexOf(":has(.aira-print-overlay) { display: revert !important; }");
      expect(hideAt).toBeGreaterThan(-1);
      expect(rootAt).toBeGreaterThan(hideAt);
      expect(hasAt).toBeGreaterThan(hideAt);
    });
  });
});

test("git tracks only the placeholder, never the real paid report", () => {
  // The real file was committed to this public repo on 2026-10-12. This reads what git holds, not the file on disk.
  const { spawnSync } = require("child_process");
  const git = spawnSync("git", ["show", ":src/report/PrintReport.jsx"], { encoding: "utf8" });
  if (git.status !== 0) return;   // a download without git has nothing to check
  expect(git.stdout.includes("export const IS_PLACEHOLDER = true")).toBe(true);
});
