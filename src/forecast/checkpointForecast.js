import { ageFromDob, parseCalendarDate } from "../engine/ages.js";
import { householdAnnualContribution } from "../engine/contributions.js";
import { expectedReturn } from "../engine/expectedReturn.js";
import { glidepathEqPct, resolveGlidepathSwitchAge } from "../engine/glidepath.js";

const YEAR_MS = 365.25 * 86400000;

/**
 * Where a checkpoint should have grown to by `toDate`, before retirement. The
 * simulation keeps no yearly rows until retirement, so there is no median to use:
 * this is the plan's expected return plus its contributions, not a simulated result.
 * shortcut: one-off windfalls are left out, add them if users record around one.
 */
export function expectedFromCheckpoint(from, toDate, params) {
  if (!from || !params) return null;
  const years = (parseCalendarDate(toDate) - parseCalendarDate(from.date)) / YEAR_MS;
  const value = Number(from.value);
  if (!(years > 0) || !(value > 0)) return null;
  const age = ageFromDob(params.dob, from.date) ?? params.currentAge;
  const flat = params.preRetireReturn;
  const pct = flat === "" || flat == null || !Number.isFinite(Number(flat))
    ? expectedReturn(glidepathEqPct(age, params.preRetireEq, params.postRetireEq, resolveGlidepathSwitchAge(params)))
    : Number(flat);
  const r = pct / 100;
  const growth = (1 + r) ** years;
  const added = householdAnnualContribution(params, age) * (r === 0 ? years : (growth - 1) / r);
  const expected = Math.round(value * growth + added);
  return Number.isFinite(expected) ? expected : null;
}

/** The latest checkpoint dated before `date`, or null when there is none. */
export function previousCheckpoint(checkpoints, date) {
  return (checkpoints || []).reduce(
    (best, c) => (c.date && c.date < date && (!best || c.date > best.date) ? c : best), null);
}

const YEARS_AFTER_RETIREMENT = 5;

/** Chart rows for the Milestones view: from the earliest checkpoint (or today) to a few years after retirement. */
export function milestoneWindow(rows, { checkpointAges = [], retireAge }) {
  if (!rows.length) return rows;
  const start = rows[0].age;
  const first = Math.min(start, ...checkpointAges.filter(Number.isFinite));
  const earlier = Array.from({ length: start - first }, (_, i) => ({ age: first + i }));
  return [...earlier, ...rows].filter((r) => r.age <= retireAge + YEARS_AFTER_RETIREMENT);
}
