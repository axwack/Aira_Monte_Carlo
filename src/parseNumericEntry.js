/* The one parser every typed number field uses. People paste what they see
 * — "$1,250,000" — and type shorthand — "1.25M", "750k". Raw `Number()`
 * returns NaN for all of those, and a field that drops NaN on the floor
 * silently discards the entry and snaps back to the old value on blur. That
 * reads as the app eating your data, with no error to explain it.
 *
 * Returns null when the text genuinely isn't a number, so the caller can
 * leave the existing value alone. Finiteness gets checked explicitly
 * because `Number("1e999")` is Infinity and passes `!isNaN` — Infinity in a
 * balance renders as "∞" and poisons every projection downstream of it. */
export function parseNumericEntry(text) {
  const cleaned = String(text).trim().replace(/[$,%\s]/g, "");
  if (!cleaned) return null;
  const suffix = /[mk]$/i.test(cleaned);
  const mult = suffix ? (/m$/i.test(cleaned) ? 1e6 : 1e3) : 1;
  const n = Number(suffix ? cleaned.slice(0, -1) : cleaned);
  return Number.isFinite(n) ? n * mult : null;
}

/**
 * Number fields (<input type="number">) reject pasted text such as "$76,905" or
 * "76,905": the browser drops the paste and the field keeps its old value. This
 * one listener, installed once for the whole app, parses the pasted text and
 * fills the field the way typing would, so every number field accepts it.
 */
export function installNumberPaste(doc = document) {
  const onPaste = (e) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== "number") return;
    const n = parseNumericEntry(e.clipboardData?.getData("text") ?? "");
    if (n === null) return;
    e.preventDefault();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(n));
    el.dispatchEvent(new Event("input", { bubbles: true }));   // React's onChange listens for this
  };
  doc.addEventListener("paste", onPaste);
  return () => doc.removeEventListener("paste", onPaste);
}
