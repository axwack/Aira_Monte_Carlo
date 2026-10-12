/**
 * PrintReport.jsx: placeholder for the public repository.
 *
 * The real printable report is a paid part of the hosted AiRA product and is not
 * included here. Production is built from a private copy of this file that has the
 * same exports. Never commit that copy: .githooks/pre-commit refuses it.
 */
import React from "react";

/** The private file does not export this, so report.test.js knows which one it has. */
export const IS_PLACEHOLDER = true;

export function formatMoney(v) {
  if (v == null || isNaN(v)) return "—";
  const n = Math.round(v);
  return `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US")}`;
}

export default function PrintReport({ onClose }) {
  return (
    <div role="dialog" aria-label="Report Not Included" style={{ position: "fixed", inset: 0, zIndex: 20000, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-base)" }}>
      <div className="chart-card" style={{ maxWidth: 360, padding: 24, textAlign: "center" }}>
        <h3>Report module not included</h3>
        <p>The printable report is part of the hosted AiRA product and is not in this build.</p>
        <button type="button" className="mbtn" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
