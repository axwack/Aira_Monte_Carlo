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
 * Wired into scripts/deploy.mjs, so a deploy cannot ship a stale count.
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = join(ROOT, "public", "verification.html");

// Jest prints "N failed, " only when something broke, so the optional group is
// what separates an all-green summary from one that must not be published.
const SUITES_SUMMARY = /Test Suites:\s+(?:(\d+) failed,\s+)?(\d+) passed,\s+(\d+) total/;
const TESTS_SUMMARY = /Tests:\s+(?:(\d+) failed,\s+)?(\d+) passed,\s+(\d+) total/;

const FILES_LINE = /Test files:\s+(\d+)/;
const TESTS_LINE = /\nTests:\s+(\d+)/;

/**
 * The counts from a react-scripts summary, or null if anything failed or the
 * summary is not there. Pure: give it the captured output.
 */
export function parseSummary(text) {
  const suites = SUITES_SUMMARY.exec(text || "");
  const tests = TESTS_SUMMARY.exec(text || "");
  if (!suites || !tests) return null;
  const [, suitesFailed, suitesPassed, suitesTotal] = suites;
  const [, testsFailed, testsPassed, testsTotal] = tests;
  if (suitesFailed || testsFailed) return null;
  if (suitesPassed !== suitesTotal || testsPassed !== testsTotal) return null;
  return { files: Number(suitesPassed), tests: Number(testsPassed) };
}

/** The counts the page currently shows, or null when its lines are missing. */
export function readPageCounts(pageText) {
  const files = FILES_LINE.exec(pageText || "");
  const tests = TESTS_LINE.exec(pageText || "");
  if (!files || !tests) return null;
  return { files: Number(files[1]), tests: Number(tests[1]) };
}

/** Does the page agree with the suite? Names both numbers when it does not. */
export function checkPage(pageText, counts) {
  const have = readPageCounts(pageText);
  if (!have) {
    return { ok: false, message: "the page has no Test files / Tests lines, so nothing can be checked" };
  }
  if (have.files === counts.files && have.tests === counts.tests) {
    return { ok: true, message: `already current: ${counts.files} files, ${counts.tests} tests` };
  }
  return {
    ok: false,
    message: `page says ${have.files} files, ${have.tests} tests; the suite is ${counts.files} files, ${counts.tests} tests`,
  };
}

/** The page with only the two digits replaced, so the spacing and markup survive. */
export function rewritePage(pageText, counts) {
  return String(pageText || "")
    .replace(/(Test files:\s+)\d+/, `$1${counts.files}`)
    .replace(/(\nTests:\s+)\d+/, `$1${counts.tests}`);
}

function run() {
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

  const counts = parseSummary(out);
  if (!counts) {
    // Say which kind of "no" this is: a red run prints its numbers differently.
    const suites = SUITES_SUMMARY.exec(out);
    const tests = TESTS_SUMMARY.exec(out);
    if (suites && tests) {
      const [, suitesFailed, suitesPassed, suitesTotal] = suites;
      const [, testsFailed, testsPassed, testsTotal] = tests;
      console.error(
        `not all green (${suitesPassed}/${suitesTotal} suites, ${testsPassed}/${testsTotal} tests` +
        `${suitesFailed || testsFailed ? ", failures reported" : ""}). ` +
        "The page says all passing, so nothing was written.",
      );
    } else {
      console.error("could not find the summary lines in the suite output. Nothing written.");
    }
    process.exit(1);
  }

  const updated = rewritePage(page, counts);

  for (const [label, value] of [["Test files:", counts.files], ["Tests:", counts.tests]]) {
    if (!updated.includes(`${label}`) || !new RegExp(`${label}\\s+${value}\\b`).test(updated)) {
      console.error(`could not place the ${label} count. Nothing written.`);
      process.exit(1);
    }
  }

  if (updated === page) {
    console.log(`verification.html already current: ${counts.files} files, ${counts.tests} tests.`);
    process.exit(0);
  }

  if (process.argv.includes("--check")) {
    console.error("verification.html is stale. Run `npm run counts` and commit the result.");
    process.exit(1);
  }

  writeFileSync(PAGE, updated);
  console.log(`verification.html updated: ${counts.files} files, ${counts.tests} tests.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
