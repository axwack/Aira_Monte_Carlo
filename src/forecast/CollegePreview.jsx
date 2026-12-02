import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { purchaseCollegePass } from "../billing/credits.js";
import { saiIncreaseFromConversion } from "./fafsaSai.js";

export const COLLEGE_PASS_PRICE = 29;

// A fixed example household, never the visitor's plan: the preview must not
// compute anything from their numbers, or the paid answer sits in the page.
const EXAMPLE = { income: 120_000, fedTaxPaid: 9_000, earned: 120_000, mfj: true, familySize: 4, assets: 50_000 };
const EXAMPLE_CONV = 40_000;
const EXAMPLE_TAX = 8_800;   // $40,000 at the 22% bracket

const INSIDE = [
  ["Which Tax Years Count", "The income years FAFSA reads for each child, through their last aid year"],
  ["Aid Cost of a Conversion", "How much each year's Roth conversion raises the Student Aid Index, and the aid lost"],
  ["Best Conversion Each Year", "The amount that saves the most once tax and lost aid are both counted"],
  ["Pell Standing", "Maximum, Partial, Minimum or None, per child"],
  ["Printable College Report", "The same analysis as pages you can hand to a planner"],
];

const money = (n) => `$${Math.round(n).toLocaleString()}`;

/**
 * What a visitor without the College Pass sees when they open the College tab:
 * a dialog over the page (like the report's unlock card), not part of the page.
 * `onClose` takes them back out of the College tab.
 */
export default function CollegePreview({ onClose = () => {} }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const rise = saiIncreaseFromConversion(EXAMPLE, EXAMPLE_CONV, EXAMPLE_TAX);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const buy = async () => {
    setBusy(true);
    setError(null);
    try {
      await purchaseCollegePass();   // redirects to Stripe; page unloads
    } catch (e) {
      setError(e.message || "Checkout failed. Please try again.");
      setBusy(false);
    }
  };

  const dialog = (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "var(--tint-black-70)", zIndex: 9000,
      display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "60px 16px", overflowY: "auto",
    }}>
      <div role="dialog" aria-modal="true" aria-labelledby="college-pass-title" onClick={(e) => e.stopPropagation()} style={{
        background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: 14,
        padding: "24px 28px", maxWidth: 560, width: "100%", boxShadow: "0 24px 60px var(--tint-black-80)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
          <div id="college-pass-title" style={{ fontSize: "var(--fs-h2)", fontWeight: 700, color: "var(--text-primary)" }}>
            College Pass, {money(COLLEGE_PASS_PRICE)}
          </div>
          <button type="button" className="sb-edit" onClick={onClose}>Not Now</button>
        </div>
        <p style={{ color: "var(--text-primary)", margin: "8px 0 14px" }}>
          Find out whether a Roth conversion costs your child college aid, and how much.
        </p>

        <div className="tip-box" style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, color: "var(--text-primary)" }}>Example Family, Not Yours</div>
          <div style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            Married, family of four, {money(EXAMPLE.income)} income, {money(EXAMPLE.assets)} in savings.
            A {money(EXAMPLE_CONV)} Roth conversion raises their Student Aid Index by{" "}
            <strong style={{ color: "var(--text-primary)" }}>{money(rise)}</strong>.
            The College Planner runs this for your own plan, year by year.
          </div>
        </div>

        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 16px" }}>
          {INSIDE.map(([title, desc]) => (
            <li key={title} style={{ padding: "8px 0", borderBottom: "1px solid var(--divider)" }}>
              <strong style={{ color: "var(--text-primary)" }}>{title}</strong>
              <span style={{ display: "block", fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{desc}</span>
            </li>
          ))}
        </ul>

        <button type="button" className="mbtn on" disabled={busy} onClick={buy} autoFocus>
          {busy ? "Opening Checkout…" : `Buy the College Pass, ${money(COLLEGE_PASS_PRICE)}`}
        </button>
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 8 }}>
          Good for 12 months from purchase. One payment, not a subscription.
          Estimates from the federal 2027-28 Student Aid Index formula, not financial or aid advice.
        </div>
        {error && <div style={{ fontSize: "var(--fs-small)", color: "var(--negative)", marginTop: 6 }}>{error}</div>}
      </div>
    </div>
  );
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
