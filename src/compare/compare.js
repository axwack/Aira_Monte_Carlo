import PEERS from "./peerData.json";
import { glidepathEqPct, resolveGlidepathSwitchAge } from "../engine/glidepath.js";

/**
 * "How Do You Compare?": where a plan sits among US households of the same age and type.
 * PEERS is built by scripts/build-peer-data.py (Federal Reserve, 2025 Survey of Consumer Finances).
 */
export const PEER_SOURCE = "Federal Reserve, 2025 Survey of Consumer Finances. AiRA's calculations; the Federal Reserve does not endorse them.";

const sum = (list, f) => (list || []).reduce((t, x) => t + (Number(f(x)) || 0), 0);

/** The user's choice, else their tax filing status. */
export const householdOf = (plan) => plan.peers?.household || (plan.filingStatus === "single" ? "single" : "couple");

/** Fed-style net worth: AiRA's own figure plus the three things a plan has no field for. */
export function peerNetWorth(plan) {
  const { vehicles = 0, business = 0, otherDebt = 0 } = plan.peers || {};
  return sum(plan.accounts, (a) => a.balance) + sum(plan.properties, (p) => (p.value || 0) - (p.mortgage || 0))
    + (Number(vehicles) || 0) + (Number(business) || 0) - (Number(otherDebt) || 0);
}

/** Share of households below `x`, 0 to 100. `cuts` are the 5th, 10th ... 95th percentiles. */
export function rankIn(cuts, x) {
  if (x < cuts[0]) return 0;
  if (x >= cuts[cuts.length - 1]) return 100;
  const i = cuts.findIndex((c) => c > x);
  return 5 * i + (5 * (x - cuts[i - 1])) / (cuts[i] - cuts[i - 1]);
}

// About 210 to 570 families per group puts a rank within about 4 places either way, so never show one number.
export function rankWords(rank, who) {
  if (rank < 10) return `Ahead of fewer than 10 of 100 ${who}`;
  if (rank >= 90) return `Ahead of more than 90 of 100 ${who}`;
  const mid = 5 * Math.round(rank / 5);
  return `Ahead of roughly ${mid - 5} to ${mid + 5} of 100 ${who}`;
}

/** Everything the report page shows, or null when the age has no group. */
export function compareToPeers(plan, age) {
  const household = householdOf(plan);
  const g = PEERS.find((x) => x.household === household && age >= x.from && (x.to == null || age <= x.to));
  if (!g) return null;
  const who = `${household === "couple" ? "couples" : "singles"} ${g.to ? `ages ${g.from} to ${g.to}` : `age ${g.from} and older`}`;
  const netWorth = peerNetWorth(plan);
  const retirement = sum((plan.accounts || []).filter((a) => a.category === "pretax" || a.category === "roth"), (a) => a.balance);
  return {
    who, families: g.families,
    netWorth: { yours: netWorth, typical: g.netWorth[9], words: rankWords(rankIn(g.netWorth, netWorth), who) },
    retirement: {
      yours: retirement, typical: g.retirement[9], none: g.noRetirement,
      words: retirement > 0 ? rankWords(rankIn(g.retirement, retirement), who) : `${g.noRetirement} of 100 ${who} also have none`,
    },
    stocks: {
      yours: Math.round(glidepathEqPct(age, plan.preRetireEq, plan.postRetireEq, resolveGlidepathSwitchAge(plan))),
      own: g.ownStocks, low: g.stockShare[0], typical: g.stockShare[1], high: g.stockShare[2],
    },
    extrasEntered: ["vehicles", "business", "otherDebt"].some((k) => Number(plan.peers?.[k]) > 0),
  };
}
