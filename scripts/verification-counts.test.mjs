// Run: node --test scripts/verification-counts.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSummary, readPageCounts, checkPage, rewritePage,
} from "./verification-counts.mjs";

// The page as it is written today: counts between other markup, which is what
// makes "change only the digits" worth testing.
const PAGE = `<h2>The Suite</h2>
  <div class="f">Test files:  124
Tests:       1637
Result:      all passing</div>
  <p>Run it with <code>npm test</code>.</p>
`;

const GREEN = `PASS src/a.test.js
PASS src/b.test.js

Test Suites: 124 passed, 124 total
Tests:       1637 passed, 1637 total
Snapshots:   0 total
Time:        71.204 s
`;

test("parseSummary reads a green run", () => {
  assert.deepEqual(parseSummary(GREEN), { files: 124, tests: 1637 });
});

test("parseSummary returns null when a test failed, so the page cannot claim all passing", () => {
  const red = `Test Suites: 1 failed, 123 passed, 124 total
Tests:       2 failed, 1635 passed, 1637 total
Time:        80.000 s
`;
  assert.equal(parseSummary(red), null);
});

test("parseSummary returns null on output with no summary at all", () => {
  assert.equal(parseSummary(""), null);
  assert.equal(parseSummary("command not found: react-scripts"), null);
  assert.equal(parseSummary(undefined), null);
});

test("parseSummary returns null when a suite failed but the counts still add up", () => {
  // pass/total agree on tests, but the suite line reports a failure.
  const red = `Test Suites: 1 failed, 123 passed, 124 total
Tests:       1637 passed, 1637 total
`;
  assert.equal(parseSummary(red), null);
});

test("readPageCounts reads the two numbers", () => {
  assert.deepEqual(readPageCounts(PAGE), { files: 124, tests: 1637 });
});

test("readPageCounts returns null when the markers are missing", () => {
  assert.equal(readPageCounts("<h2>The Suite</h2>\n<p>nothing here</p>\n"), null);
});

test("checkPage passes when the page matches the suite", () => {
  const r = checkPage(PAGE, { files: 124, tests: 1637 });
  assert.equal(r.ok, true);
});

test("checkPage fails on a stale page and names both numbers", () => {
  const r = checkPage(PAGE, { files: 124, tests: 1639 });
  assert.equal(r.ok, false);
  assert.match(r.message, /1637/);
  assert.match(r.message, /1639/);
});

test("checkPage fails rather than passing when the markers are missing", () => {
  const r = checkPage("<p>no counts here</p>", { files: 124, tests: 1637 });
  assert.equal(r.ok, false);
});

test("rewritePage changes only the counts", () => {
  const out = rewritePage(PAGE, { files: 130, tests: 1700 });
  assert.equal(out, PAGE.replace("124", "130").replace("1637", "1700"));
  // Everything except the two digit runs is untouched.
  assert.equal(out.replace(/130/g, "124").replace(/1700/g, "1637"), PAGE);
  assert.match(out, /Test files:  130\nTests:       1700\n/);
});

test("rewritePage is idempotent", () => {
  const once = rewritePage(PAGE, { files: 130, tests: 1700 });
  const twice = rewritePage(once, { files: 130, tests: 1700 });
  assert.equal(twice, once);
});

test("rewritePage keeps the page's own spacing", () => {
  const odd = 'Test files: 7\nTests:   9\n';
  assert.equal(rewritePage(odd, { files: 12, tests: 34 }), 'Test files: 12\nTests:   34\n');
});
