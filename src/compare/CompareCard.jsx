import React from "react";
import { ANumInput } from "../planInputs/inputs.jsx";
import { PaidBadge } from "../forecast/CollegeAidPanel.jsx";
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

/** Net Worth tab: offers the paid comparison, or collects what it needs once the report is bought. */
export default function CompareCard({ plan, onChange, locked, canOpen, onOpenReport }) {
  const set = (key, value) => onChange({ ...plan.peers, [key]: value });
  return (
    <section className="chart-card" aria-labelledby="compare-title">
      <h3 id="compare-title" style={{ ...SECTION_TITLE_STYLE, margin: 0 }}>
        How Do You Compare?{locked && <PaidBadge title="Part of the printable report" />}
      </h3>
      {locked ? (
        <>
          <p style={text}>
            See how your net worth, retirement accounts and share in stocks compare with couples or singles your age,
            using the Federal Reserve&rsquo;s 2025 household survey. It is a page in the printable report.
          </p>
          <p style={{ ...text, borderLeft: "3px solid var(--accent-gold)", paddingLeft: 12 }}>
            <strong>Made-up example, not your result:</strong> &ldquo;Your plan lasts in 86 of 100 simulated markets.
            Your net worth is ahead of roughly 60 to 70 of 100 couples ages 55 to 64.&rdquo;
          </p>
        </>
      ) : (
        <>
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
        </>
      )}
      <button type="button" className="mbtn" disabled={!canOpen} onClick={onOpenReport}>
        {locked ? `See The Report, $${REPORT_PRICE_USD}` : "Open My Report"}
      </button>
      {!canOpen && <span style={{ marginLeft: 10, fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>Run Monte Carlo first.</span>}
    </section>
  );
}
