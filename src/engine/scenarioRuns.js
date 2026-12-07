/**
 * scenarioRuns.js — the engine half of two Brand v2 panels:
 *
 *   Idea 6, "what moves the plan most": re-run the Monte Carlo with ONE thing
 *   made worse, and rank the factors by how much success rate they cost.
 *
 *   Idea 5, "three scenarios": run conservative / base / aggressive bundles and
 *   report each success rate.
 *
 * Both are the same operation, so they share one rule: the Monte Carlo itself
 * lives in App.jsx (runMC), and this module owns the WHAT — which factors, how
 * far, in which direction, and how the answers are ranked. The runner is passed
 * in, so this file has no browser dependency and the logic can be tested against
 * a stub.
 *
 * TWO THINGS THAT MAKE THE NUMBERS HONEST:
 *
 * 1. Same seed, every run. The difference between two Monte Carlo runs that used
 *    different random paths is mostly luck, not the factor. `runSensitivity` and
 *    `runScenarios` pass one seed through to every call, so the only thing that
 *    changes is the parameter. Use a fixed seed and say so on screen.
 * 2. Same path count, every run. A 500-path run and a 3,000-path run are not
 *    comparable; the cheaper one is noisier by construction. Both helpers take
 *    one `paths` value and use it everywhere.
 */

const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The factors, all moved in the ADVERSE direction, because the panel is titled
 * "what moves the plan most" — a retiree is asking what hurts, not what helps.
 *
 * Each `apply` returns a new profile object; it never mutates the caller's.
 * The magnitudes are one notch on purpose: big enough to show up above the noise
 * of a 500-path run, small enough to stay inside a plausible range.
 */
export const SENSITIVITY_FACTORS = [
  {
    id: "inflation",
    label: "Inflation runs 1 point hotter",
    apply: (p) => ({ ...p, inf: num(p.inf, 2.5) + 1 }),
  },
  {
    id: "equity_mix",
    label: "Retirement mix holds 10 points less stock",
    apply: (p) => ({ ...p, postRetireEq: clamp(num(p.postRetireEq, 70) - 10, 0, 100) }),
  },
  {
    id: "spending",
    label: "You spend 10% more than planned",
    apply: (p) => ({ ...p, sp: Math.round(num(p.sp, 0) * 1.1) }),
  },
  {
    id: "ss_cola",
    label: "Social Security raises run 1 point lower",
    apply: (p) => ({ ...p, ssCola: num(p.ssCola, 2.4) - 1 }),
  },
  {
    id: "pre_equity",
    label: "Working years hold 10 points less stock",
    apply: (p) => ({ ...p, preRetireEq: clamp(num(p.preRetireEq, 91) - 10, 0, 100) }),
  },
];

/**
 * The three bundles. Deliberately correlated rather than three random dials: a
 * conservative future is hotter inflation AND thinner returns AND more spending,
 * because that is the shape a bad retirement actually takes — the same reasoning
 * as the paired bootstrap in the Monte Carlo itself.
 *
 * The optimistic case is not "everything is great": inflation 1 point lower,
 * spending 5% below plan, and 5 points more stock. Social Security keeps its
 * stated COLA in both — assuming benefits outrun prices would flatter the plan.
 */
export const SCENARIOS = [
  {
    id: "conservative",
    name: "Conservative",
    apply: (p) => ({
      ...p,
      inf: num(p.inf, 2.5) + 1,
      sp: Math.round(num(p.sp, 0) * 1.1),
      postRetireEq: clamp(num(p.postRetireEq, 70) - 15, 0, 100),
    }),
  },
  {
    id: "base",
    name: "Base",
    apply: (p) => ({ ...p }),
  },
  {
    id: "aggressive",
    name: "Aggressive",
    apply: (p) => ({
      ...p,
      inf: Math.max(0, num(p.inf, 2.5) - 1),
      sp: Math.round(num(p.sp, 0) * 0.95),
      postRetireEq: clamp(num(p.postRetireEq, 70) + 5, 0, 100),
    }),
  },
];

/** Turns a runner's answer into a 0..1 rate, or NaN so the caller can show "—". */
function rateOf(result) {
  const rate = typeof result === "number" ? result : result?.rate;
  const n = Number(rate);
  return Number.isFinite(n) ? clamp(n, 0, 1) : NaN;
}

const pct = (rate) => (Number.isFinite(rate) ? Math.round(rate * 1000) / 10 : null);

/**
 * Idea 6. Run the base profile once, then once per factor, and rank by the cost
 * in success-rate points.
 *
 * @param {object}   o.baseParams  the profile as entered
 * @param {function} o.runner      (params, paths, seed) => { rate } — runMC's shape
 * @param {number}   o.paths       one path count for every run (default 500)
 * @param {number}   o.seed        one seed for every run (default 42)
 * @param {number}   o.limit       how many factors to return (default 5)
 * @returns {{ baseRatePct: number|null, factors: Array<{id,label,altRatePct,deltaPp}> }}
 */
export function runSensitivity({ baseParams, runner, paths = 500, seed = 42, limit = 5 } = {}) {
  if (typeof runner !== "function") throw new Error("runSensitivity needs a runner(params, paths, seed)");
  const baseRate = rateOf(runner(baseParams, paths, seed));

  const factors = SENSITIVITY_FACTORS.map((factor) => {
    const altRate = rateOf(runner(factor.apply(baseParams), paths, seed));
    const deltaPp = Number.isFinite(baseRate) && Number.isFinite(altRate)
      ? Math.round((altRate - baseRate) * 1000) / 10
      : null;
    return {
      id: factor.id,
      label: factor.label,
      altRatePct: pct(altRate),
      deltaPp,
    };
  })
    .filter((f) => f.deltaPp !== null)
    // Biggest movement first, in either direction: a factor that HELPS is still
    // worth knowing about, and silently hiding it would make the list look more
    // decisive than it is.
    .sort((a, b) => Math.abs(b.deltaPp) - Math.abs(a.deltaPp));

  return { baseRatePct: pct(baseRate), factors: factors.slice(0, Math.max(0, limit)) };
}

/**
 * Idea 5. Run each bundle against one base profile, same paths, same seed.
 *
 * @returns {Array<{id,name,ratePct,deltaPp}>} in SCENARIOS order, so the UI can
 *          render Conservative / Base / Aggressive left to right without sorting.
 */
export function runScenarios({ baseParams, runner, paths = 500, seed = 42 } = {}) {
  if (typeof runner !== "function") throw new Error("runScenarios needs a runner(params, paths, seed)");
  const baseRate = rateOf(runner(SCENARIOS.find((s) => s.id === "base").apply(baseParams), paths, seed));

  return SCENARIOS.map((scenario) => {
    const rate = rateOf(runner(scenario.apply(baseParams), paths, seed));
    const deltaPp = Number.isFinite(baseRate) && Number.isFinite(rate)
      ? Math.round((rate - baseRate) * 1000) / 10
      : null;
    return {
      id: scenario.id,
      name: scenario.name,
      ratePct: pct(rate),
      deltaPp,
    };
  });
}
