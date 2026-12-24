import fs from "fs";
import path from "path";
import { resolveImportedCheckpoints } from "./importCheckpoints";

const april = { id: "1", date: "2026-04-26", value: 2000000, note: "Start" };
const july = { id: "2", date: "2026-07-01", value: 2100000, note: "" };

test("a file with no checkpoints never erases the saved ones", () => {
  for (const file of [[], undefined, null]) {
    expect(resolveImportedCheckpoints([april], file)).toEqual({ checkpoints: [april], fileOnly: null, replaced: 0 });
  }
});

test("a file's checkpoints load when none are saved, without asking", () => {
  expect(resolveImportedCheckpoints([], [april])).toEqual({ checkpoints: [april], fileOnly: null, replaced: 0 });
});

test("the same checkpoints on both sides need no question", () => {
  expect(resolveImportedCheckpoints([april], [{ ...april }]).fileOnly).toBeNull();
});

test("different checkpoints are combined by date, and the file-only list is offered", () => {
  const r = resolveImportedCheckpoints([july], [april]);
  expect(r.checkpoints).toEqual([april, july]);
  expect(r.fileOnly).toEqual([april]);
  expect(r.replaced).toBe(0);
});

test("on the same date the file's value wins, and the change is counted", () => {
  const fixed = { ...april, id: "9", value: 1900000 };
  const r = resolveImportedCheckpoints([april, july], [fixed]);
  expect(r.checkpoints).toEqual([fixed, july]);
  expect(r.replaced).toBe(1);
});

test("the Import button uses the rule", () => {
  const src = fs.readFileSync(path.join(__dirname, "App.jsx"), "utf8");
  expect(src).toContain("resolveImportedCheckpoints(assumptions.checkpoints, data.checkpoints)");
  expect(src).toContain("checkpoints: importedCps.checkpoints,");
});
