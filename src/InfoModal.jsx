import React from "react";
import ReactDOM from "react-dom";

/**
 * The shared info dialog, out of App.jsx so files App imports can use it
 * without importing App back (App -> MCAdvancedSettings -> App was a cycle).
 */
export const withAlpha = (color, hexAlpha) => {
  if (typeof color !== "string" || !color.includes("var(")) return `${color}${hexAlpha}`;
  const pct = Math.round((parseInt(hexAlpha, 16) / 255) * 1000) / 10;
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
};

export function InfoModal({ title, children, accent = "var(--chart-2)", trigger, maxWidth = 480, bodyMaxHeight = null, open: controlledOpen, onClose, closeLabel = "Got it" }) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const trigRef = React.useRef(null);
  const setOpen = (next) => {
    if (isControlled) { if (!next && onClose) onClose(); }
    else setUncontrolledOpen(next);
    if (!next) trigRef.current?.focus(); // hand focus back to whatever opened it
  };
  // Keyboard users open with Enter/Space; the trigger is a span (not a
  // <button>) because some callers place it inside other controls.
  const trigProps = {
    ref: trigRef, role: "button", tabIndex: 0, "aria-haspopup": "dialog", className: "info-trig",
    onClick: () => setOpen(true),
    onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } },
  };
  const overlay = open ? ReactDOM.createPortal(
    <div
      onClick={() => setOpen(false)}
      style={{ position:"fixed", inset:0, background:"var(--tint-black-60)", zIndex:99999,
        display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}
    >
      <div
        role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}
        tabIndex={-1}
        ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }}
        onClick={e => e.stopPropagation()}
        style={{ outline:"none", background:"var(--card-bg-raised)", border:`1px solid ${withAlpha(accent, "44")}`, borderRadius:12,
          padding:28, maxWidth, width:"100%", boxShadow:"0 24px 60px var(--tint-black-60)",
          maxHeight: "calc(100vh - 48px)", display: "flex", flexDirection: "column" }}
      >
        {/* Uniform header for EVERY info modal: an accent icon badge + the
            title carrying a 2.5px accent underline (the "how it works" look),
            over a faint accent hairline that separates header from body. One
            shell, so every modal in the app reads as one family. */}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:12,
          marginBottom:18, paddingBottom:12, borderBottom:`1px solid ${withAlpha(accent, "22")}`, flexShrink: 0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
            <span aria-hidden="true" style={{ display:"inline-flex", alignItems:"center", justifyContent:"center",
              width:28, height:28, borderRadius:8, background:withAlpha(accent, "1a"),
              border:`1px solid ${withAlpha(accent, "44")}`, color:accent, fontSize: "var(--fs-body)", fontWeight:700, flexShrink:0 }}>ⓘ</span>
            <div style={{ fontSize: "var(--fs-h2)", fontWeight:700, color:"var(--text-primary)", lineHeight:1.3,
              borderBottom:`2.5px solid ${accent}`, paddingBottom:4 }}>{title}</div>
          </div>
          <button onClick={() => setOpen(false)} aria-label="Close"
            style={{ background:"transparent", border:"none", color:"var(--text-muted)",
              cursor:"pointer", fontSize: "var(--fs-h2)", lineHeight:1, marginTop:2, flexShrink:0 }}>×</button>
        </div>
        <div style={{ fontSize: "var(--fs-body)", color:"var(--text-secondary)", lineHeight:1.7,
          ...(bodyMaxHeight ? { maxHeight: bodyMaxHeight, overflowY: "auto", paddingRight: 6 } : {}) }}>{children}</div>
        <button onClick={() => setOpen(false)}
          style={{ marginTop:20, width:"100%", background:withAlpha(accent, "22"),
            border:`1px solid ${withAlpha(accent, "44")}`, borderRadius:8, padding:"8px 0",
            color:accent, fontSize: "var(--fs-body)", fontWeight: 700, cursor:"pointer", flexShrink: 0 }}>
          {closeLabel}
        </button>
      </div>
    </div>,
    document.body
  ) : null;
  return (
    <>
      {trigger ? (
        <span {...trigProps} style={{ cursor:"pointer", display:"inline-flex" }}>
          {trigger}
        </span>
      ) : isControlled ? null : (
        <span
          {...trigProps} aria-label="More info"
          style={{ display:"inline-flex", alignItems:"center", justifyContent:"center",
            width:16, height:16, borderRadius:"50%", background:"var(--card-border)",
            border:`1px solid ${withAlpha(accent, "44")}`, color:accent, fontSize: "var(--fs-small)", fontWeight:700,
            cursor:"pointer", flexShrink:0 }}
          title="Click for more info"
        >?</span>
      )}
      {overlay}
    </>
  );
}
