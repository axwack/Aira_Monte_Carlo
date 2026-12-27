import fs from "fs";
import path from "path";

// RothLadder moved to forecast/RothLadder.jsx; the ratchet still covers it.
// The three DSH screens left App.jsx on 2026-12-01, so they are listed by their
// own paths — otherwise their emoji quietly stop being guarded.
const SRC = ["App.jsx", "forecast/RothLadder.jsx", "report/TaxDetailsModal.jsx", "report/SectionDisclaimer.jsx", "planInputs/MCAdvancedSettings.jsx", "planInputs/inputs.jsx"].map((f) => fs.readFileSync(path.join(__dirname, f), "utf8")).join("\n");
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]/u;
const isComment = (l) => /^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l);

// Design #23: no emoji in the chrome (tabs, buttons, headings, labels). The ones left are status dots,
// table legends and data glyphs, still to be decided one by one. This is a ratchet: a new emoji line
// fails the build; after removing some, lower MAX to the new count so they cannot creep back.
const MAX = 90;

test("emoji lines in App.jsx never grow past the ratchet", () => {
  const lines = SRC.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => EMOJI.test(l) && !isComment(l));
  expect(lines.length).toBeLessThanOrEqual(MAX);
});

test("the Analysis sub-tabs and Roth view tabs carry plain Title Case names", () => {
  const block = SRC.slice(SRC.indexOf("const SCENARIO_SUBTABS"), SRC.indexOf("const SCENARIO_SUBTABS") + 600);
  expect(block).not.toMatch(EMOJI);
  expect(block).not.toMatch(/"[A-Z]{3,}( [A-Z]{3,})*"/);
  // Owner rule: every word of a label starts with a capital.
  expect([...block.matchAll(/\["\w+",\s*"([^"]+)"\]/g)].map((m) => m[1]).filter((l) => /(^| )[a-z]/.test(l))).toEqual([]);
});
