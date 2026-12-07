import { useState } from "react";

//#C0341
/*#C0342*/
export function SectionDisclaimer({ children, summary }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      role="note"
      style={{
        fontSize: "var(--fs-small)",
        lineHeight: 1.55,
        color: "var(--text-muted)",
        background: "rgba(251,191,36,0.04)",
        border: "1px solid rgba(251,191,36,0.16)",
        borderLeft: "2px solid rgba(251,191,36,0.55)",
        borderRadius: 7,
        padding: "6px 10px",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ minWidth: 0 }}>
          <strong style={{ color: "var(--warn-text, #fbbf24)" }}>Not financial advice.</strong>{" "}
          {summary || "Hypothetical model projections, not predictions. Consult a licensed professional before acting."}
        </span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          style={{
            background: "none", border: "none", padding: 0, cursor: "pointer",
            color: "var(--warn-text, #fbbf24)", fontSize: "var(--fs-small)", fontWeight: 700, fontFamily: "var(--font-sans)",
            whiteSpace: "nowrap", textDecoration: "underline", textUnderlineOffset: 2,
          }}
        >
          {open ? "Hide full disclosure ▴" : "Full disclosure ▾"}
        </button>
      </div>
      {open && (
        <div style={{ marginTop: 7, paddingTop: 7, borderTop: "1px solid rgba(251,191,36,0.16)" }}>
          {children}
        </div>
      )}
    </div>
  );
}
