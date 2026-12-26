import React from "react";
import { ANumInput } from "../planInputs/inputs.jsx";
import { SECTION_TITLE_STYLE } from "../SectionHeader.jsx";
import { REPORT_PRICE_USD } from "../billing/credits.js";
import { householdOf } from "./compare.js";

const text = { fontSize: "var(--fs-body)", color: "var(--text-secondary)", lineHeight: 1.55, margin: "8px 0", maxWidth: "68ch" };
const label = { display: "block", fontSize: "var(--fs-label)", color: "var(--text-secondary)" };
const caption = { display: "block", marginBottom: 4 };
const EXTRAS = [
  ["vehicles", "Vehicles, What They Would Sell For"],
  ["business", "Your Share Of Any Business"],
  ["otherDebt", "Other Debts (Cards, Car, Student Loans)"],
];

/** Full-width strip at the top of the Net Worth tab, until the report is bought. */
export function CompareBanner({ onOpenReport }) {
  return (
    <section aria-labelledby="compare-ad" style={{ background: "var(--card-bg)", borderBottom: "2px solid var(--accent)", padding: "12px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 24px" }}>
      <h2 id="compare-ad" style={{ margin: 0, fontSize: "var(--fs-h1)", fontWeight: 700, lineHeight: 1.2, color: "var(--accent)" }}>
        How Do You Compare With Others Your Age?
      </h2>
      <p style={{ margin: 0, fontSize: "var(--fs-body)", lineHeight: 1.45, color: "var(--text-secondary)", flex: "1 1 340px" }}>
        Rank your net worth, retirement accounts and share in stocks against couples or singles your age, using the
        Federal Reserve&rsquo;s 2025 survey. Part of the printable report.
      </p>
      <button type="button" className="mbtn on" style={{ padding: "9px 18px", fontSize: "var(--fs-body)", fontWeight: 600 }} onClick={onOpenReport}>
        See The Report, ${REPORT_PRICE_USD}
      </button>
    </section>
  );
}

/** Net Worth tab: collects what the comparison needs once the report is bought. */
export default function CompareCard({ plan, onChange, canOpen, onOpenReport }) {
  const set = (key, value) => onChange({ ...plan.peers, [key]: value });
  return (
    <section className="chart-card" aria-labelledby="compare-title">
      <h3 id="compare-title" style={{ ...SECTION_TITLE_STYLE, margin: 0 }}>
        How Do You Compare?
      </h3>
      <p style={text}>
        This page is in your report. The survey counts a few things AiRA does not ask for elsewhere. Add them here
        for a fair ranking. They do not change your forecast.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, margin: "12px 0" }}>
        <label style={label}>
          <span style={caption}>Compare Me With</span>
          <select value={householdOf(plan)} onChange={(e) => set("household", e.target.value)}
            style={{ background: "var(--bg-base)", border: "1px solid var(--card-border)", color: "var(--text-primary)", borderRadius: 6, padding: "6px 8px", fontSize: "var(--fs-label)" }}>
            <option value="couple">Couples</option>
            <option value="single">Singles</option>
          </select>
        </label>
        {EXTRAS.map(([key, name]) => (
          <label key={key} style={label}>
            <span style={caption}>{name}</span>
            <ANumInput value={plan.peers?.[key] ?? 0} onSet={(v) => set(key, v)} min={0} max={100_000_000} step={1000} />
          </label>
        ))}
      </div>
      <button type="button" className="mbtn" disabled={!canOpen} onClick={onOpenReport}>
        Open My Report
      </button>
      {!canOpen && <span style={{ marginLeft: 10, fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>Run Monte Carlo first.</span>}
    </section>
  );
}
