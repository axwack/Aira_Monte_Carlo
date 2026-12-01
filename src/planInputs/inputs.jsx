import { useEffect, useRef, useState } from "react";
import { parseNumericEntry } from "../parseNumericEntry";

/**
 * The numeric input primitives, moved out of App.jsx on 2026-12-01 so that
 * src/planInputs/MCAdvancedSettings.jsx can use them without importing App.jsx
 * back (App imports MCAdvancedSettings, so that direction was a cycle).
 *
 * shortcut: App.jsx still carries its own copy of these two until
 * APP_JSX_REQUESTS #40 deletes it and imports from here. Until then, change
 * both copies or neither.
 */

/*#C0812*/
export function selectAllOnFocus(e) {
  const el = e.target;
  requestAnimationFrame(() => { try { el.select(); } catch { /*#C0813*/ } });
}

export function ANumInput({ value, onSet, min, max, step, suffix = "", plain = false }) {
  const [isFocused, setIsFocused] = useState(false);
  const [localValue, setLocalValue] = useState("");
  //#C0814
  const allowDecimals = step != null && !Number.isInteger(step);
  //#C0815
  const lo = min ?? -Infinity;
  const hi = max ?? Infinity;
  const inputRef = useRef(null);
  //#C0816
  const typedSinceFocus = useRef(false);

  //#C0817
  useEffect(() => {
    if (!isFocused) {
      setLocalValue(value != null && !isNaN(value) ? value.toString() : "");
    }
  }, [value, isFocused]);

  const handleChange = (e) => {
    const raw = e.target.value;
    typedSinceFocus.current = true;
    setLocalValue(raw);            //#C0818
    //#C0819
    const num = raw.trim() === "" ? 0 : parseNumericEntry(raw);
    if (num !== null) {
      //#C0820
      onSet(max != null ? Math.min(max, num) : num);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    //#C0821
    const typed  = localValue.trim() === "" ? 0 : parseNumericEntry(localValue);
    const fallbk = value != null && !isNaN(value) ? value : null;
    const base   = typed !== null ? typed : fallbk;
    if (base === null) return;              //#C0822
    const clamped = Math.max(lo, Math.min(hi, base));
    if (!Number.isFinite(clamped)) return;  //#C0823
    if (clamped !== value) onSet(clamped);
    setLocalValue(clamped.toString());
  };

  const displayValue = isFocused
    ? localValue
    : (value != null && !isNaN(value)
        ? (plain ? String(value) : new Intl.NumberFormat('en-US').format(value))
        : "");

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <input
        ref={inputRef}
        type="text"
        inputMode={allowDecimals ? "decimal" : "numeric"}
        value={displayValue}
        onChange={handleChange}
        onFocus={() => {
          setIsFocused(true);
          typedSinceFocus.current = false;
          //#C0824
          requestAnimationFrame(() => {
            const el = inputRef.current;
            if (!el || typedSinceFocus.current) return;
            if (typeof document !== "undefined" && document.activeElement !== el) return;
            try { el.select(); } catch { /*#C0825*/ }
          });
        }}
        onBlur={handleBlur}
        style={{
          width: "120px",
          maxWidth: "100%",
          background: "var(--bg-base)",
          border: "1px solid var(--card-border)",
          color: "var(--text-primary)",
          borderRadius: 6,
          padding: "4px 8px",
          fontSize: "var(--fs-label)",
          fontFamily: "var(--font-mono)",
          textAlign: "right",
        }}
      />
      {suffix && <span style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)" }}>{suffix}</span>}
    </div>
  );
}
