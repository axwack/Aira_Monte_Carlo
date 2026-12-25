/**
 * reportUnlock.test.js — client-side report paywall gate
 * (isReportUnlocked())
 *
 * The report is a one-time purchase; credits never open it (owner ruling, 2026-12-25).
 */
const fs = require("fs");
const path = require("path");

import { isReportUnlocked } from "./credits.js";

const SERVER_SRC = fs.readFileSync(
  path.join(__dirname, "../../functions/api/report-unlock.js"),
  "utf8"
);

const REPORT_UNLOCK_KEY = "aira_report_unlock";

test("the server has no way to open the report with credits", () => {
  expect(SERVER_SRC).not.toMatch(/onRequestPost|UPDATE customers|INSERT INTO/);
});

describe("isReportUnlocked()", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("returns false when nothing is stored", () => {
    expect(isReportUnlocked()).toBe(false);
  });

  test("returns true for a fresh (future) unlock window", () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // +1h
    localStorage.setItem(REPORT_UNLOCK_KEY, JSON.stringify({ unlockedUntil: future }));
    expect(isReportUnlocked()).toBe(true);
  });

  test("returns false for an expired unlock window", () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // -1h
    localStorage.setItem(REPORT_UNLOCK_KEY, JSON.stringify({ unlockedUntil: past }));
    expect(isReportUnlocked()).toBe(false);
  });

  test("returns false and does not throw on corrupt JSON", () => {
    localStorage.setItem(REPORT_UNLOCK_KEY, "not valid json{{{");
    expect(() => isReportUnlocked()).not.toThrow();
    expect(isReportUnlocked()).toBe(false);
  });
});
