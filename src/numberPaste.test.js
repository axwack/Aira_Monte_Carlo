/** Pasting "$76,905" into a number field fills it with 76905 (browsers drop it otherwise). */
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { installNumberPaste, parseNumericEntry } from "./parseNumericEntry";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function paste(el, text) {
  const e = new Event("paste", { bubbles: true, cancelable: true });
  e.clipboardData = { getData: () => text };
  el.dispatchEvent(e);
  return e;
}

test("a pasted amount with $ and commas lands in a React number field", () => {
  const uninstall = installNumberPaste();
  const seen = [];
  function Field() {
    const [v, setV] = useState(0);
    seen.push(v);
    return <input type="number" value={v} onChange={(e) => setV(Number(e.target.value) || 0)} />;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<Field />); });
  const input = container.querySelector("input");
  let e;
  act(() => { e = paste(input, " $76,905 "); });
  expect(e.defaultPrevented).toBe(true);
  expect(seen[seen.length - 1]).toBe(76905);
  act(() => { e = paste(input, "hello"); });            // not a number: left to the browser
  expect(e.defaultPrevented).toBe(false);
  expect(seen[seen.length - 1]).toBe(76905);
  act(() => root.unmount());
  container.remove();
  uninstall();
});

test("the parser reads what people paste and type", () => {
  expect(parseNumericEntry("$1,250,000")).toBe(1_250_000);
  expect(parseNumericEntry("750k")).toBe(750_000);
  expect(parseNumericEntry("1.25M")).toBe(1_250_000);
  expect(parseNumericEntry("abc")).toBeNull();
});
