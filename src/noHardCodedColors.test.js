import fs from "fs";
import path from "path";

// RothLadder moved to forecast/RothLadder.jsx; the ratchet still covers it.
// The three DSH screens left App.jsx on 2026-12-01, so they are listed by their
// own paths — otherwise their colours quietly stop being guarded.
const SRC = ["App.jsx", "forecast/RothLadder.jsx", "report/TaxDetailsModal.jsx", "report/SectionDisclaimer.jsx", "planInputs/MCAdvancedSettings.jsx", "planInputs/inputs.jsx"].map((f) => fs.readFileSync(path.join(__dirname, f), "utf8")).join("\n");
const COLOR = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([0-9., ]+\)/g;
const skip = (l) => /^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l) || /^\s*--[a-z0-9-]+\s*:/.test(l); // comments and the theme's own definitions

// Colors should come from the theme (var(--positive), var(--accent-gold) ...) so one edit re-themes the app and
// contrast is checked in one place. This is a ratchet: a new literal color fails the build; after replacing
// some, lower MAX to the new count.
const MAX = 455;

test("hard-coded colors in App.jsx never grow past the ratchet", () => {
  const n = SRC.split("\n").filter((l) => !skip(l)).reduce((sum, l) => sum + (l.match(COLOR) || []).length, 0);
  expect(n).toBeLessThanOrEqual(MAX);
});

test("the two retired literals stay out", () => {
  const body = SRC.split("\n").filter((l) => !skip(l)).join("\n");
  for (const c of ["#4fd88f", "#f4d35e", "#64748b", "#2563eb"]) expect(body).not.toContain(c);
});

// Appending hex alpha to a colour breaks the moment that colour is a var(); withAlpha() handles both.
test("no colour gets hex alpha by string concatenation", () => {
  const src = fs.readFileSync(path.join(__dirname, "App.jsx"), "utf8");
  expect(src).not.toMatch(/\b(?:cat\.color|color) \+ "[0-9a-fA-F]{2}"/);
});
