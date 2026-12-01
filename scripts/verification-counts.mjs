#!/usr/bin/env node
/**
 * Keeps the two test counts on public/verification.html honest.
 *
 * The page tells readers how many test files and tests there are and that they all
 * pass. Those numbers were hand-copied, so they went stale the first time anyone
 * added a test — a page that exists to prove we check our work, showing a number
 * nobody checked.
 *
 * This runs the suite, reads the summary line, and writes the counts back. It
 * refuses to write if anything failed: the page may claim "all passing" only when
 * that is true.
 *
 *   node scripts/verification-counts.mjs           # update the page
 *   node scripts/verification-counts.mjs --check   # fail if it is stale, write nothing
 *
 * Wired into `prebuild`, so a build cannot ship a stale count.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = join(ROOT, "public", "verification.html");
const page = readFileSync(PAGE, "utf8");

console.log("running the suite to count it…");
let out;
try {
  out = execSync("CI=true npx react-scripts test --watchAll=false 2>&1", {
    cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000,
  });
} catch (e) {
  out = `${e.stdout ?? ""}${e.stderr ?? ""}`;   // test failures exit non-zero; still parse the summary
}

const suites = out.match(/Test Suites:\s+(\d+) passed,\s+(\d+) total/);
const tests = out.match(/Tests:\s+(\d+) passed,\s+(\d+) total/);
if (!suites || !tests) {
  console.error("could not find the summary lines in the suite output. Nothing written.");
  process.exit(1);
}
const [, suitesPassed, suitesTotal] = suites;
const [, testsPassed, testsTotal] = tests;

if (suitesPassed !== suitesTotal || testsPassed !== testsTotal) {
  console.error(
    `not all green (${suitesPassed}/${suitesTotal} suites, ${testsPassed}/${testsTotal} tests). ` +
    "The page says all passing, so nothing was written.",
  );
  process.exit(1);
}

// Keep whatever spacing the page already uses; replace only the digits.
const updated = page
  .replace(/(Test files:\s+)\d+/, `$1${suitesPassed}`)
  .replace(/(\nTests:\s+)\d+/, `$1${testsPassed}`);

for (const [label, value] of [["Test files:", suitesPassed], ["Tests:", testsPassed]]) {
  if (!updated.includes(`${label}`) || !new RegExp(`${label}\\s+${value}\\b`).test(updated)) {
    console.error(`could not place the ${label} count. Nothing written.`);
    process.exit(1);
  }
}

if (updated === page) {
  console.log(`verification.html already current: ${suitesPassed} files, ${testsPassed} tests.`);
  process.exit(0);
}

if (process.argv.includes("--check")) {
  console.error("verification.html is stale. Run `npm run counts` and commit the result.");
  process.exit(1);
}

writeFileSync(PAGE, updated);
console.log(`verification.html updated: ${suitesPassed} files, ${testsPassed} tests.`);
