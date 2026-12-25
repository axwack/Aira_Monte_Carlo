import { expectedFromCheckpoint, milestoneWindow, previousCheckpoint } from "./forecast/checkpointForecast";

const params = { dob: "1970-01-01", currentAge: 50, retireAge: 60, preRetireEq: 90, postRetireEq: 60, preRetireReturn: 10 };
const from = { date: "2020-01-01", value: 1000000 };

test("one year grows by the plan's return", () => {
  expect(expectedFromCheckpoint(from, "2021-01-01", params) / 1100000).toBeCloseTo(1, 3);
});

test("contributions are added, and a zero return does not divide by zero", () => {
  const e = expectedFromCheckpoint(from, "2021-01-01", { ...params, preRetireReturn: 0, taxableContrib: 12000 });
  expect(Math.abs(e - 1012000)).toBeLessThan(100);
});

test("a blank flat return falls back to the stock and bond mix", () => {
  const e = expectedFromCheckpoint(from, "2021-01-01", { ...params, preRetireReturn: "" });
  expect(e).toBeGreaterThan(1000000);
  expect(e).toBeLessThan(1200000);
});

test("nothing to compare returns null, never a made-up number", () => {
  expect(expectedFromCheckpoint(null, "2021-01-01", params)).toBeNull();
  expect(expectedFromCheckpoint(from, "2020-01-01", params)).toBeNull();
  expect(expectedFromCheckpoint(from, "2021-01-01", null)).toBeNull();
});

test("the previous checkpoint is the nearest earlier date, whatever the order", () => {
  const a = { date: "2026-01-01" }, b = { date: "2026-04-01" }, c = { date: "2026-07-01" };
  expect(previousCheckpoint([c, a, b], "2026-07-01")).toBe(b);
  expect(previousCheckpoint([c, a, b], "2026-01-01")).toBeNull();
});

test("the Milestones view runs from the earliest checkpoint to five years after retirement", () => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ age: 56 + i }));
  const ages = (checkpointAges) => milestoneWindow(rows, { checkpointAges, retireAge: 60 }).map((r) => r.age);
  expect(ages([])).toEqual([56, 57, 58, 59, 60, 61, 62, 63, 64, 65]);
  expect(ages([54, 56, null])[0]).toBe(54);
  expect(milestoneWindow([], { checkpointAges: [54], retireAge: 60 })).toEqual([]);
});
