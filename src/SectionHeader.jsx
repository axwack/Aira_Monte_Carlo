import React from "react";

/**
 * The one heading for every collapsible card: Title Case label at body size,
 * a single ▸ that turns when open, an optional muted hint, Show/Hide at the
 * right. Every card uses this so no two cards look hand-made differently.
 */
export const SECTION_TITLE_STYLE = { fontSize: "var(--fs-body)", fontWeight: 700, color: "var(--text-primary)" };

export default function SectionHeader({ label, open, onToggle, hint }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      style={{
        width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
        cursor: "pointer", padding: "10px 0", background: "transparent", border: "none", textAlign: "left",
        borderBottom: "1px solid var(--divider)", marginBottom: open ? 14 : 0, fontFamily: "var(--font-sans)",
      }}
    >
      <span style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
        <span aria-hidden="true" style={{ color: "var(--text-muted)", display: "inline-block", transform: open ? "rotate(90deg)" : "none", transition: "transform 120ms ease" }}>▸</span>
        <span style={SECTION_TITLE_STYLE}>{label}</span>
        {hint && <span style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{hint}</span>}
      </span>
      <span style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{open ? "Hide" : "Show"}</span>
    </button>
  );
}
