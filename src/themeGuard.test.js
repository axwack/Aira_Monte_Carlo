/**
 * Theme guard: new UI must use the theme tokens. These counts only go down;
 * when you replace more literals with tokens, lower the number here.
 */
import fs from "fs";
import path from "path";

const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const APP = read("App.jsx") + "\n" + read("forecast/RothLadder.jsx");
const count = (re, s = APP) => (s.match(re) || []).length;

test("no new hard-coded hex colors in App.jsx", () => {
  expect(count(/#[0-9a-fA-F]{6}\b/g)).toBeLessThanOrEqual(287);
});

test("no all-caps labels, purple gradients or hand-typed mono font in the app's own screens", () => {
  for (const f of ["App.jsx", "forecast/RothLadder.jsx", "ai/ai-analysis.js", "forecast/CheckpointsPanel.jsx", "forecast/PlanReview.jsx", "forecast/LimitsTable.jsx", "forecast/CollegeAidPanel.jsx", "forecast/CollegePreview.jsx", "CountdownCard.jsx", "report/PrintReport.jsx", "report/TaxDetailsModal.jsx", "report/SectionDisclaimer.jsx", "planInputs/RealEstateSection.jsx", "planInputs/BudgetEditor.jsx", "planInputs/MCAdvancedSettings.jsx", "planInputs/inputs.jsx"]) {
    const s = read(f);
    expect([f, count(/textTransform:\s*"uppercase"|text-transform:\s*uppercase/g, s)]).toEqual([f, 0]);
    expect([f, count(/linear-gradient\(135deg/g, s)]).toEqual([f, 0]);
    expect([f, count(/["']'JetBrains Mono'/g, s)]).toEqual([f, 0]);
  }
});

test("no emoji in the app's own screens", () => {
  const emoji = /[\u{1F300}-\u{1FAFF}]/u;
  for (const f of ["App.jsx", "forecast/RothLadder.jsx", "ai/ai-analysis.js", "forecast/CheckpointsPanel.jsx", "forecast/PlanReview.jsx", "forecast/LimitsTable.jsx", "forecast/CollegeAidPanel.jsx", "forecast/CollegePreview.jsx", "CountdownCard.jsx", "about.js", "report/PrintReport.jsx", "report/TaxDetailsModal.jsx", "report/SectionDisclaimer.jsx", "planInputs/RealEstateSection.jsx", "planInputs/BudgetEditor.jsx", "planInputs/MCAdvancedSettings.jsx", "planInputs/inputs.jsx"]) {
    const lines = read(f).split("\n").filter((l) => emoji.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l));
    expect([f, lines]).toEqual([f, []]);
  }
});
