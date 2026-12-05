// Pulls a school cost file from the College Scorecard API.
// Usage: SCORECARD_API_KEY=... node scripts/pull-college-costs.mjs [IPEDS ids...]
import { mkdirSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";

// Pinned to one Scorecard release. When it changes, update these from the data
// dictionary's Most_Recent_Inst_Cohort_Map tab (the API does not report years).
export const RELEASE = { apiYear: 2025, released: "2026-11-02", published: "2025-26", aided: "2024-25" };
const DEFAULT_IDS = ["100751", "104179", "106397", "126614", "129020"]; // Sample: state flagships, first five states alphabetically after skipping Alaska
const BANDS = ["0-30000", "30001-48000", "48001-75000", "75001-110000", "110001-plus"];

const FIELDS = [
  "cost.tuition.in_state", "cost.tuition.out_of_state",
  "cost.roomboard.oncampus", "cost.roomboard.offcampus", "cost.booksupply",
  "cost.otherexpense.oncampus", "cost.otherexpense.offcampus",
  "cost.attendance.academic_year", "cost.avg_net_price.overall",
  ...["public", "private"].flatMap((s) => BANDS.flatMap((b) => [
    `cost.net_price.${s}.by_income_level.${b}`, `cost.title_iv.${s}.by_income_level.${b}`,
  ])),
];

export const LIMITS = [
  "Net price and its income bands cover full-time, first-time undergraduates receiving federal (Title IV) aid, not all students.",
  "At public schools net price covers in-state students only; it says nothing about out-of-state cost.",
  "Cost of attendance is an average over living arrangements, for an earlier year than tuition.",
  "At public schools do not use cost of attendance for out-of-state families: it can be below out-of-state tuition alone, so do not fill the planner's cost field from it.",
  "The top income band is everything over $110,000. Bands use family income, not the Student Aid Index.",
  "Past averages, not an offer or a prediction. Confirm with the school's net price calculator.",
  "null means the Scorecard publishes no value.",
];

export function buildQuery(ids) {
  const y = RELEASE.apiYear;
  const fields = ["id", "school.name", "school.state", "school.ownership", "school.price_calculator_url",
    ...FIELDS.flatMap((f) => [`${y}.${f}`, `latest.${f}`])];
  return new URLSearchParams({ id: ids.join(","), per_page: "100", _fields: fields.join(",") });
}

export function buildFile(ids, response, pulled) {
  const y = RELEASE.apiYear;
  const schools = ids.map((id) => {
    const r = response.results?.find((x) => String(x.id) === id);
    if (!r) throw new Error(`No school returned for IPEDS id ${id}`);
    for (const f of FIELDS) {
      const pinned = r[`${y}.${f}`] ?? null;
      if (pinned !== null && r[`latest.${f}`] !== pinned) {
        throw new Error(`Scorecard "latest" no longer matches ${y} (${id} ${f}): new or revised release. Update RELEASE.`);
      }
    }
    const v = (f) => r[`${y}.${f}`] ?? null;
    if (v("cost.tuition.in_state") === null && v("cost.attendance.academic_year") === null) {
      throw new Error(`No ${y} cost data for IPEDS id ${id} (program-year school, or the release changed)`);
    }
    const publicSchool = r["school.ownership"] === 1;
    const sector = publicSchool ? "public" : "private";
    return {
      ipedsId: id,
      name: r["school.name"],
      state: r["school.state"],
      public: publicSchool,
      netPriceCalculator: r["school.price_calculator_url"] ?? null,
      published: {
        tuitionInState: v("cost.tuition.in_state"),
        tuitionOutOfState: v("cost.tuition.out_of_state"),
        roomBoardOnCampus: v("cost.roomboard.oncampus"),
        roomBoardOffCampus: v("cost.roomboard.offcampus"),
        booksSupplies: v("cost.booksupply"),
        otherOnCampus: v("cost.otherexpense.oncampus"),
        otherOffCampus: v("cost.otherexpense.offcampus"),
      },
      aided: {
        costOfAttendance: v("cost.attendance.academic_year"),
        averageNetPrice: v("cost.avg_net_price.overall"),
        netPriceByIncome: Object.fromEntries(BANDS.map((b) => [b, {
          netPrice: v(`cost.net_price.${sector}.by_income_level.${b}`),
          students: v(`cost.title_iv.${sector}.by_income_level.${b}`),
        }])),
      },
    };
  });
  return {
    source: "U.S. Department of Education, College Scorecard API",
    dataReleased: RELEASE.released,
    pulled,
    academicYear: {
      published: RELEASE.published,
      netPriceCalculator: RELEASE.published,
      aided: RELEASE.aided,
    },
    limits: LIMITS,
    schools,
  };
}

async function main() {
  const env = fileURLToPath(new URL("../.env", import.meta.url));
  if (existsSync(env)) process.loadEnvFile(env);
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_IDS;
  // shortcut: one request, 100 ids max; add paging when a pull needs more.
  if (ids.length > 100 || !ids.every((i) => /^\d{6}$/.test(i))) throw new Error("Give 1-100 six-digit IPEDS ids");
  const key = process.env.SCORECARD_API_KEY || "DEMO_KEY";
  if (key === "DEMO_KEY") console.warn("No SCORECARD_API_KEY: using DEMO_KEY (about 10 requests).");
  // Key goes in a header so it never lands in a URL or error message.
  const res = await fetch(`https://api.data.gov/ed/collegescorecard/v1/schools?${buildQuery(ids)}`,
    { headers: { "X-Api-Key": key }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Scorecard API returned HTTP ${res.status}`);
  const file = buildFile(ids, await res.json(), new Date().toISOString().slice(0, 10));
  const dir = new URL("../data/college/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  const out = new URL("costs.json", dir);
  const tmp = new URL("costs.json.tmp", dir);
  writeFileSync(tmp, JSON.stringify(file, null, 2) + "\n");
  renameSync(tmp, out);
  console.log(`${file.schools.length} schools -> ${fileURLToPath(out)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
