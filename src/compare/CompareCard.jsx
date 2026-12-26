import React from "react";
import { ANumInput } from "../planInputs/inputs.jsx";
import { SECTION_TITLE_STYLE } from "../SectionHeader.jsx";
import { REPORT_PRICE_USD } from "../billing/credits.js";
import { compareToPeers, householdOf } from "./compare.js";

const text = { fontSize: "var(--fs-body)", color: "var(--text-secondary)", lineHeight: 1.55, margin: "8px 0", maxWidth: "68ch" };
const label = { display: "block", fontSize: "var(--fs-label)", color: "var(--text-secondary)" };
const caption = { display: "block", marginBottom: 4 };
const EXTRAS = [
  ["vehicles", "Vehicles, What They Would Sell For"],
  ["business", "Your Share Of Any Business"],
  ["otherDebt", "Other Debts (Cards, Car, Student Loans)"],
];

/** Full-width band at the top of the Net Worth tab, until the report is bought. Never shows the user's own ranking. */
export function CompareBanner({ plan, age, onOpenReport }) {
  const peers = compareToPeers(plan, age);
  if (!peers) return null;   // the survey has no group for this age, so there is nothing to sell
  return (
    <section aria-labelledby="compare-ad" style={{ background: "var(--accent)", color: "var(--bg-base)", padding: "14px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 24px" }}>
      <div style={{ flex: "1 1 340px" }}>
        <h2 id="compare-ad" style={{ margin: 0, fontSize: "var(--fs-h1)", fontWeight: 800, lineHeight: 1.2 }}>
          At {Math.floor(age)}, Are You Ahead Or Behind?
        </h2>
        <p style={{ margin: "4px 0 0", fontSize: "var(--fs-body)", lineHeight: 1.45 }}>
          See how your net worth, retirement accounts and share in stocks rank against {peers.who}. Based on the
          Federal Reserve&rsquo;s 2025 survey, in your printable report.
        </p>
      </div>
      <button type="button" className="mbtn" style={{ padding: "11px 22px", fontSize: "var(--fs-body)", fontWeight: 700, background: "var(--bg-base)", color: "var(--text-primary)", borderColor: "transparent" }} onClick={onOpenReport}>
        See Where I Rank, ${REPORT_PRICE_USD}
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
