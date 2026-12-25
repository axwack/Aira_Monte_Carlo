import React, { useState } from "react";
import SectionHeader from "../SectionHeader";
import { LIMITS, LIMITS_CHECKED_ON, LIMITS_YEARS } from "../yearlyLimits.js";

const cell = { padding: "6px 8px 6px 0", fontSize: "var(--fs-body)", color: "var(--text-secondary)", textAlign: "left", fontWeight: 400 };
const num = { ...cell, textAlign: "right", fontFamily: "var(--font-mono)", color: "var(--text-primary)", whiteSpace: "nowrap" };
const head = { ...cell, fontSize: "var(--fs-small)", color: "var(--text-muted)", fontWeight: 700 };

/** Yearly IRS, Social Security and Medicare limits. Free, dated, no AI. */
export default function LimitsTable() {
  const [open, setOpen] = useState(false);
  const checked = new Date(`${LIMITS_CHECKED_ON}T12:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return (
    <div className="chart-card">
      <SectionHeader label={`${LIMITS_YEARS.join(" And ")} Limits`} open={open} onToggle={() => setOpen((o) => !o)} hint={`Free · Checked ${checked}`} />
      {open && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={head} scope="col">Limit</th>
              {LIMITS_YEARS.map((y) => <th key={y} style={{ ...head, textAlign: "right" }} scope="col">{y}</th>)}
              <th style={{ ...head, textAlign: "right" }} scope="col">Source</th>
            </tr></thead>
            {LIMITS.map((g) => (
              <tbody key={g.group}>
                <tr><th colSpan={2 + LIMITS_YEARS.length} scope="colgroup" style={{ ...cell, fontWeight: 700, color: "var(--text-primary)", paddingTop: 14 }}>{g.group}</th></tr>
                {g.rows.map((r) => (
                  <tr key={r.label} style={{ borderTop: "1px solid var(--divider)" }}>
                    <th scope="row" style={cell}>{r.label}</th>
                    {r.values.map((v, i) => <td key={LIMITS_YEARS[i]} style={num}>{v}</td>)}
                    <td style={{ ...cell, textAlign: "right" }}><a href={r.source[1]} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>{r.source[0]}</a></td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
          <p style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.55 }}>For reference only.</p>
        </div>
      )}
    </div>
  );
}
