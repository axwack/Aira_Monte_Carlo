import { firstToDie, firstDeathYear, personAgeNow } from "./engine/ages.js";
import { survivorShare } from "./engine/expenses.js";

/**
 * What the user still has to say about this income if `who` dies: "owner" (whose it is),
 * "share" (what the survivor keeps), or null. A 100% share needs no owner.
 */
export function missingSurvivorChoice(inc, who) {
  if (!(Number(inc?.annual) > 0) || inc.survivorPct === 100) return null;
  if (!inc.owner) return "owner";
  return inc.owner === who && inc.survivorPct == null ? "share" : null;
}

/** The same question for the death this plan models; null when none is, or the income ends before it. */
export function needsSurvivorChoice(inc, plan) {
  // The form can hold an old currentAge next to a newer birthday.
  const deathYear = firstDeathYear({ ...plan, currentAge: personAgeNow(plan) ?? plan?.currentAge });
  if (!Number.isFinite(deathYear) || (inc?.endYear && inc.endYear < deathYear)) return null;
  return missingSurvivorChoice(inc, firstToDie(plan));
}

/** The incomes as they pay once `who` has already died. */
export function incomesAfterDeath(incomes, who) {
  return (incomes || []).map((inc) => {
    if ((inc.owner || "primary") !== who) return inc;
    const share = survivorShare(inc);
    return { ...inc, annual: (inc.annual || 0) * share, growthAmount: (inc.growthAmount || 0) * share };
  });
}

/** The "Spouse passes early" stress test: the plan as if the spouse were already gone. Without a spouse, a rough stand-in. */
export function spouseDiesOnDayOne(p) {
  const couple = !!p.spouse?.enabled;
  return {
    ...p,
    ssb: couple ? Math.max(p.ssb || 0, p.spouse.ssb || 0) : Math.round((p.ssb || 0) * 0.67),
    otherIncomes: couple ? incomesAfterDeath(p.otherIncomes, "spouse") : p.otherIncomes,
    spouse: { ...(p.spouse || {}), enabled: false },
    filingStatus: "single",
    twoHousehold: false,
  };
}
