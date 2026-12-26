import React, { useState } from "react";

/** Number format and number box shared by the College planner and its year window. */
export const money = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;
export const num = { fontFamily: "var(--font-mono)", textAlign: "right" };
export const inputStyle = {
  width: "100%", background: "var(--bg-base)", border: "1px solid var(--card-border)", color: "var(--text-primary)",
  borderRadius: 6, padding: "4px 6px", fontSize: "var(--fs-label)", ...num,
};
export const NumIn = ({ value, onChange, step = 1000, label, min = 0 }) => {
  // Keep what is being typed: a lone "-" reads as empty, and showing the saved 0 would erase it.
  const [draft, setDraft] = useState(null);
  return (
    <input type="number" aria-label={label} value={draft ?? value} min={min ?? undefined} step={step} style={inputStyle}
      onFocus={(e) => e.target.select()} onBlur={() => setDraft(null)}
      onChange={(e) => { setDraft(e.target.value === "" ? "" : null); onChange(Number(e.target.value) || 0); }} />
  );
};
/** Boxes that can hold a loss: rental, K-1 or business losses, and SAI offsets. */
export const minFor = (k) => (["other", "selfEmp", "adjust"].includes(k) ? null : 0);
