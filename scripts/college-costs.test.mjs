// Run: node --test scripts/college-costs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { buildFile, buildQuery, main } from "./pull-college-costs.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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

// --- main() tests with stubbed fetch ---

function stubFetch(response, status = 200) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(response), { status, headers: { "Content-Type": "application/json" } });
  return originalFetch;
}

async function runMainWithTempDir(args, fetchResponse, status = 200) {
  const originalFetch = stubFetch(fetchResponse, status);
  const originalKey = process.env.SCORECARD_API_KEY;
  const tempDir = mkdtempSync(join(tmpdir(), "college-costs-"));
  const dirUrl = new URL(`file://${tempDir}/`);
  process.env.SCORECARD_API_KEY = "test-key";
  try {
    await main(args, dirUrl);
    return tempDir;
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.SCORECARD_API_KEY; else process.env.SCORECARD_API_KEY = originalKey;
  }
}

test("main: rejects bad ids and 101 ids, fetch never called", async () => {
  let fetchCalled = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetchCalled = true; return new Response("{}", { status: 200 }); };
  // A temp folder, so a broken check could not overwrite the real data/college/.
  const dirUrl = new URL(`file://${mkdtempSync(join(tmpdir(), "college-costs-"))}/`);
  try {
    for (const ids of [["12"], ["12345"], Array(101).fill("100751")]) {
      await assert.rejects(main(ids, dirUrl), /Give 1-100 six-digit IPEDS ids/);
    }
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("main: key sent in X-Api-Key header, not in URL", async () => {
  const captured = { headers: null, url: null };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    captured.url = url;
    captured.headers = opts?.headers;
    return new Response(JSON.stringify({ results: [{ id: "100751", "school.name": "Test", "school.state": "AL", "school.ownership": 1, "2025.cost.tuition.in_state": 10000, "latest.cost.tuition.in_state": 10000, "2025.cost.attendance.academic_year": 20000, "latest.cost.attendance.academic_year": 20000 }] }), { status: 200 });
  };
  const tempDir = mkdtempSync(join(tmpdir(), "college-costs-"));
  const dirUrl = new URL(`file://${tempDir}/`);
  process.env.SCORECARD_API_KEY = "test-key";
  try {
    await main(["100751"], dirUrl);
    assert.ok(!captured.url?.includes("test-key"), "key not in URL");
    assert.equal(captured.headers?.["X-Api-Key"], "test-key");
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SCORECARD_API_KEY;
  }
});

test("main: good response writes costs.json and no .tmp remains", async () => {
  const response = { results: [{ id: "100751", "school.name": "Test", "school.state": "AL", "school.ownership": 1, "2025.cost.tuition.in_state": 10000, "latest.cost.tuition.in_state": 10000, "2025.cost.attendance.academic_year": 20000, "latest.cost.attendance.academic_year": 20000 }] };
  const tempDir = await runMainWithTempDir(["100751"], response);
  const fs = await import("node:fs");
  const files = fs.readdirSync(tempDir);
  assert.ok(files.includes("costs.json"), "costs.json exists");
  assert.ok(!files.includes("costs.json.tmp"), "no .tmp file");
  const content = JSON.parse(fs.readFileSync(join(tempDir, "costs.json"), "utf8"));
  assert.equal(content.schools.length, 1);
  assert.equal(content.schools[0].ipedsId, "100751");
});

test("main: HTTP 500 rejects and writes nothing", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("Server Error", { status: 500 });
  const tempDir = mkdtempSync(join(tmpdir(), "college-costs-"));
  const dirUrl = new URL(`file://${tempDir}/`);
  process.env.SCORECARD_API_KEY = "test-key";
  try {
    await assert.rejects(main(["100751"], dirUrl), /Scorecard API returned HTTP 500/);
    const fs = await import("node:fs");
    const files = fs.readdirSync(tempDir);
    assert.equal(files.length, 0, "no files written on error");
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SCORECARD_API_KEY;
  }
});
