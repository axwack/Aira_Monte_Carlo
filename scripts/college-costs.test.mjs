// Run: node --test scripts/college-costs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildFile, buildQuery } from "./pull-college-costs.mjs";

// Values from a real University of Alabama response (release 2026-11-02).
const school = (over = {}) => {
  const vals = {
    "cost.tuition.in_state": 12484, "cost.tuition.out_of_state": 35342,
    "cost.attendance.academic_year": 33924, "cost.avg_net_price.overall": 20202,
    "cost.net_price.public.by_income_level.110001-plus": 25653,
    "cost.title_iv.public.by_income_level.110001-plus": 480,
  };
  const r = { id: 100751, "school.name": "The University of Alabama", "school.state": "AL", "school.ownership": 1 };
  for (const [k, v] of Object.entries(vals)) r[`2025.${k}`] = r[`latest.${k}`] = v;
  return { results: [{ ...r, ...over }] };
};

test("maps a public school and records years", () => {
  const f = buildFile(["100751"], school(), "2026-12-05");
  assert.deepEqual(f.academicYear, { published: "2025-26", netPriceCalculator: "2025-26", aided: "2024-25" });
  const s = f.schools[0];
  assert.equal(s.published.tuitionOutOfState, 35342);
  assert.deepEqual(s.aided.netPriceByIncome["110001-plus"], { netPrice: 25653, students: 480 });
  assert.equal(s.aided.netPriceByIncome["0-30000"].netPrice, null);
  assert.equal(s.netPriceCalculator, null);
});

test("refuses a newer release, a missing school and an empty year", () => {
  assert.throws(() => buildFile(["100751"], school({ "latest.cost.tuition.in_state": 13000 }), "x"), /Update RELEASE/);
  assert.throws(() => buildFile(["104179"], school(), "x"), /No school returned/);
  assert.throws(() => buildFile(["100751"], school({ "2025.cost.tuition.in_state": null, "2025.cost.attendance.academic_year": null }), "x"), /No 2025 cost data/);
});

test("query asks for the pinned and latest year and carries no key", () => {
  const q = buildQuery(["100751", "104179"]).toString();
  assert.match(q, /2025\.cost\.tuition\.in_state/);
  assert.match(q, /latest\.cost\.tuition\.in_state/);
  assert.doesNotMatch(q, /api_key/);
});
