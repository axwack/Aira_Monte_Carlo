import { runSensitivity, runScenarios, SENSITIVITY_FACTORS, SCENARIOS } from "./engine/scenarioRuns.js";

// A stub Monte Carlo: success falls with inflation and spending, rises with the
// equity mix. Deterministic, so every assertion is arithmetic rather than luck —
// which is the point of keeping the runner out of the engine module.
const makeStub = (log = []) => (params, paths, seed) => {
  log.push({ params, paths, seed });
  const rate = 0.9
    - (params.inf - 2.5) * 0.05
    - (params.sp / 100_000) * 0.10
    + (params.postRetireEq - 70) * 0.001;
  return { rate };
};

const BASE = Object.freeze({ inf: 2.5, sp: 100_000, postRetireEq: 70, preRetireEq: 91, ssCola: 2.4 });

describe("runSensitivity — what moves the plan most", () => {
  test("ranks factors by how far success rate moves", () => {
    const { factors, baseRatePct } = runSensitivity({ baseParams: BASE, runner: makeStub() });
    expect(baseRatePct).toBe(80);
    expect(factors[0].id).toBe("inflation");
    // stubbed -1pp on both; order within a tie is declaration order, so assert the value
    expect(factors[0].deltaPp).toBe(-5);
    const magnitudes = factors.map((f) => Math.abs(f.deltaPp));
    expect(magnitudes).toEqual([...magnitudes].sort((a, b) => b - a));
  });

  test("gives every run the same paths and seed, or the deltas are partly luck", () => {
    const log = [];
    runSensitivity({ baseParams: BASE, runner: makeStub(log), paths: 400, seed: 7 });
    expect(log).toHaveLength(1 + SENSITIVITY_FACTORS.length);
    expect(log.every((c) => c.paths === 400)).toBe(true);
    expect(log.every((c) => c.seed === 7)).toBe(true);
  });

  test("honours the limit", () => {
    const { factors } = runSensitivity({ baseParams: BASE, runner: makeStub(), limit: 2 });
    expect(factors).toHaveLength(2);
  });

  test("never mutates the caller's profile", () => {
    expect(() => runSensitivity({ baseParams: BASE, runner: makeStub() })).not.toThrow();
    expect(BASE.inf).toBe(2.5);
  });

  test("drops a factor the runner could not measure instead of inventing a delta", () => {
    const stub = (params) => ({ rate: params.inf > 2.5 ? NaN : 0.8 });
    const { factors } = runSensitivity({ baseParams: BASE, runner: stub });
    expect(factors.some((f) => f.id === "inflation")).toBe(false);
    expect(factors.every((f) => Number.isFinite(f.deltaPp))).toBe(true);
  });

  test("refuses to run without a runner", () => {
    expect(() => runSensitivity({ baseParams: BASE })).toThrow(/runner/);
  });
});

describe("runScenarios — conservative, base, aggressive", () => {
  test("comes back in the order the UI renders", () => {
    const out = runScenarios({ baseParams: BASE, runner: makeStub() });
    expect(out.map((s) => s.id)).toEqual(["conservative", "base", "aggressive"]);
  });

  test("conservative is worse than base, aggressive is better", () => {
    const out = runScenarios({ baseParams: BASE, runner: makeStub() });
    const by = Object.fromEntries(out.map((s) => [s.id, s.ratePct]));
    expect(by.conservative).toBeLessThan(by.base);
    expect(by.base).toBeLessThan(by.aggressive);
    expect(by.base).toBe(80);
  });

  test("base carries no delta, and the others are relative to it", () => {
    const out = runScenarios({ baseParams: BASE, runner: makeStub() });
    expect(out.find((s) => s.id === "base").deltaPp).toBe(0);
    expect(out.find((s) => s.id === "conservative").deltaPp).toBeLessThan(0);
    expect(out.find((s) => s.id === "aggressive").deltaPp).toBeGreaterThan(0);
  });

  test("same seed and paths for all three", () => {
    const log = [];
    runScenarios({ baseParams: BASE, runner: makeStub(log), paths: 300, seed: 11 });
    expect(log.every((c) => c.paths === 300 && c.seed === 11)).toBe(true);
  });

  test("a scenario set that cannot be run reports null, not zero", () => {
    const out = runScenarios({ baseParams: BASE, runner: () => ({ rate: NaN }) });
    expect(out.every((s) => s.ratePct === null && s.deltaPp === null)).toBe(true);
  });

  test("the three bundles differ in more than one dimension", () => {
    // Correlated by design: a bad future is hotter inflation AND more spending AND
    // less stock, not one dial turned.
    const conservative = SCENARIOS.find((s) => s.id === "conservative").apply(BASE);
    expect(conservative.inf).toBeGreaterThan(BASE.inf);
    expect(conservative.sp).toBeGreaterThan(BASE.sp);
    expect(conservative.postRetireEq).toBeLessThan(BASE.postRetireEq);
    // Social Security keeps its stated COLA in both directions rather than being
    // flattered by an optimistic assumption.
    expect(conservative.ssCola).toBe(BASE.ssCola);
  });
});
