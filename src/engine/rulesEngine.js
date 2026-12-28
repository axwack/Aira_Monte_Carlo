/**
 * rulesEngine.js — Declarative, extensible action-card rules registry.
 *
 * To add a new rule: append an object to RULES. No other file needs changing.
 *
 * Each rule shape:
 *   id        — unique string key
 *   category  — display label (e.g. "Tax", "RMD")
 *   law       — optional citation (e.g. "SECURE 2.0 §107")
 *   priority  — "red"|"yellow"|"green" OR (ctx) => "red"|"yellow"|"green"
 *   condition — (ctx) => boolean
 *   action    — string OR (ctx) => string
 *   reason    — string OR (ctx) => string
 *   deadline  — string OR (ctx) => string
 *
 * ctx = { params, mc, assumptions, currentYear, retireYear, daysToRetire, wrPct }
 * wrPct is the header's withdrawal rate (computeInitialWR().steadyWRpct), in percent.
 * Never derive it from sp / port: that divides retirement spending by today's balance.
 */

// buildRothExplorer.js only imports expectedReturn.js, so pulling from it here
// can't create a cycle back through App.jsx. Same RMD symbols the sim engines
// use, so the Action Plan cards can never quote a different RMD age or divisor.
import { getRmdStartAge, RMD_DIV } from "./buildRothExplorer.js";
import { filesJointlyAt, spouseAgeAt } from "./ages.js";
// Table II (joint) divisors come from the shared src/data table, keyed by BOTH
// ages and gated on the IRS ">10 years younger" rule inside jointRmdDivisor.
import { jointRmdDivisor } from "../data/jointRmdTable.js";
import { irmaaTableFor } from "../data/irmaa2027.js";
import { selectPortfolioAtAge } from "./mcSelectors.js";

// ─── Shared helpers ────────────────────────────────────────────────────────────

function accts(params) { return params.accounts || []; }
function preTaxTotal(params) {
  return accts(params).filter(a => a.category === "pretax").reduce((s, a) => s + (a.balance || 0), 0);
}
function rothTotal(params) {
  return accts(params).filter(a => a.category === "roth").reduce((s, a) => s + (a.balance || 0), 0);
}
function taxableTotal(params) {
  return accts(params).filter(a => a.category === "taxable").reduce((s, a) => s + (a.balance || 0), 0);
}
function hsaTotal(params) {
  return accts(params).filter(a => a.category === "hsa").reduce((s, a) => s + (a.balance || 0), 0);
}
function preTaxPct(params) { return params.port > 0 ? preTaxTotal(params) / params.port : 0; }
function rothPct(params)   { return params.port > 0 ? rothTotal(params)   / params.port : 0; }

/**
 * RMD start age for the Action Plan cards — has to match every engine.
 *
 * Used to have its own getRMDAge(currentAge, currentYear) here that derived
 * birthYear as currentYear - currentAge and bucketed into 72/73/75 itself.
 * Two bugs in that: it lost dob precision near a birthday, and it ignored
 * params.rmdStartAge (the user's explicit override), so a card could show a
 * different RMD age than the engines actually used.
 *
 * Pulling getRmdStartAge from buildRothExplorer.js instead of reimplementing
 * it — that file only imports expectedReturn.js, so this stays acyclic (App.jsx
 * imports rulesEngine.js, never the other way), and we don't end up with a
 * fourth copy of the SECURE 2.0 ladder.
 *
 * Same resolution order as the engines: explicit override wins, otherwise the
 * statutory age from dob/birthYear.
 */
function resolveRmdAge(params) {
  if (typeof params.rmdStartAge === "number" && params.rmdStartAge > 0) return params.rmdStartAge;
  return getRmdStartAge({
    dob: params.dob,
    birthYear: params.birthYear,
    currentAge: params.currentAge,
  });
}

/**
 * RMD divisor at a given age — Table II (joint) or the Uniform Lifetime table.
 * Used to be a hardcoded 24.0 that didn't match any age in either IRS table.
 *
 * The joint table needs BOTH ages (owner and spouse) and the IRS rule that the
 * spouse be more than 10 years younger, so this delegates to the shared
 * jointRmdDivisor; the guard is filesJointlyAt, which covers a "single" filing
 * status and a spouse who has already died — the same gate the waterfall
 * engine uses.
 */
function rmdDivisorAt(params, age) {
  const useJoint = (params.useJointRmdTable ?? false) && filesJointlyAt(params, age);
  const joint = useJoint ? jointRmdDivisor(age, spouseAgeAt(params, age)) : null;
  // Tables run to 105+; fall back to the oldest defined entry rather than NaN.
  return joint ?? RMD_DIV[age] ?? RMD_DIV[105] ?? 2.0;
}

function yearsToRMD(params) {
  return resolveRmdAge(params) - params.currentAge;
}

// ─── Rules registry ────────────────────────────────────────────────────────────
// Add new rules here. Order within priority tier does not matter — evaluateRules sorts.

export const RULES = [

  // ── RED ────────────────────────────────────────────────────────────────────

  {
    id: "mc-below-80",
    category: "Monte Carlo",
    priority: "red",
    condition: ({ mc }) => mc && mc.rate < 0.80,
    action: "Success rate below 80%",
    reason: ({ mc }) => `${(mc.rate * 100).toFixed(1)}% — plan needs restructuring`,
    deadline: "Now",
  },
  {
    id: "mc-critical",
    category: "Monte Carlo",
    priority: "red",
    condition: ({ mc, params }) => mc && mc.rate < 0.70,
    action: "Plan failure risk — urgent review",
    reason: ({ mc, params }) => `Less than 70% success to age ${params.endAge}`,
    deadline: "Now",
  },
  {
    id: "swr-danger",
    category: "Withdrawal Rate",
    priority: "red",
    condition: ({ wrPct }) => wrPct > 5.0,
    action: "Withdrawal rate dangerously high",
    reason: ({ wrPct }) => `${wrPct.toFixed(1)}% at retirement — safe benchmark is 4%`,
    deadline: "Now",
  },
  {
    id: "pretax-rmd-bomb",
    category: "Tax",
    law: "SECURE 2.0 Act §107 — RMD age 73/75",
    priority: "red",
    condition: ({ params }) => preTaxPct(params) > 0.75,
    action: "Pre-tax concentration — RMD bomb",
    reason: ({ params, currentYear }) =>
      `${(preTaxPct(params) * 100).toFixed(0)}% pre-tax — forced RMDs begin age ${resolveRmdAge(params)}`,
    deadline: ({ params }) => `Before age ${params.retireAge + 2}`,
  },
  {
    id: "domicile-nj",
    category: "Domicile",
    priority: "red",
    condition: ({ params, daysToRetire }) =>
      daysToRetire < 730 && !params.twoHousehold &&
      (params.stateOfResidence === "NJ" || !params.stateOfResidence),
    action: "FL domicile not established",
    reason: "NJ tax on withdrawals = $50,000+ lifetime loss",
    deadline: "Before D-Day",
  },
  {
    id: "portfolio-underfunded-60",
    category: "Savings",
    priority: "red",
    condition: ({ params, assumptions, mc }) => {
      // Fire if MC rate is critically low, OR if no MC has been run yet and portfolio is severely underfunded
      if (mc) return mc.rate < 0.70;
      const goal = assumptions?.portfolioGoal || 1_000_000;
      return (params.port / goal) * 100 < 60;
    },
    action: ({ params, mc }) =>
      mc
        ? `MC success rate critically low — ${(mc.rate * 100).toFixed(1)}%`
        : "Portfolio severely underfunded",
    reason: ({ params, assumptions, mc }) => {
      const goal = assumptions?.portfolioGoal || 1_000_000;
      const fmt = v => `$${Math.round(v).toLocaleString()}`;
      if (!mc) {
        return `$${Math.round(goal - params.port).toLocaleString()} gap to ${fmt(goal)} Reassess goal — run Monte Carlo to assess real risk`;
      }
      // selectPortfolioAtAge, not a raw mc.pcts.find() — a duplicated inline
      // version of this same lookup lived here AND at the "portfolio-underfunded-75"
      // rule below, each with its own `if (p25 && p50)` gate that treats a
      // genuine $0 median the same as "no data" (0 is falsy). null (missing)
      // vs 0 (really zero) now stay distinguishable, same as everywhere else
      // this figure is read — see CLAUDE.md rule 8.
      const p25 = selectPortfolioAtAge(mc, params.retireAge, { retireAge: params.retireAge, pct: "p25" });
      const p50 = selectPortfolioAtAge(mc, params.retireAge, { retireAge: params.retireAge, pct: "p50" });
      let msg = `Only ${(mc.rate * 100).toFixed(1)}% of 3,000 paths reach age ${params.endAge || 90} — plan failure is likely`;
      if (p25 != null && p50 != null) {
        msg += `. At retirement (age ${params.retireAge}): median ${fmt(p50)}, worst-25% scenario only ${fmt(p25)}`;
      }
      return msg;
    },
    deadline: "Now",
  },

  // ── SECURE 2.0 / RMD countdown rules ─────────────────────────────────────

  {
    id: "rmd-window-close",
    category: "RMD",
    law: "SECURE 2.0 Act §107 — IRS Pub 590-B",
    priority: ({ params, currentYear }) =>
      yearsToRMD(params) <= 3 ? "red" : "yellow",
    condition: ({ params, currentYear }) => {
      const yrs = yearsToRMD(params);
      return yrs > 0 && yrs <= 7 && preTaxPct(params) > 0.40;
    },
    action: ({ params, currentYear }) =>
      `RMD window — ${yearsToRMD(params)} years to forced distributions`,
    reason: ({ params, currentYear }) => {
      const rmdAge = resolveRmdAge(params);
      const prePct = (preTaxPct(params) * 100).toFixed(0);
      return `RMD age ${rmdAge} per SECURE 2.0. ${prePct}% pre-tax — convert now to reduce future forced income`;
    },
    deadline: ({ params, currentYear }) =>
      `Age ${resolveRmdAge(params)}`,
  },
  {
    id: "rmd-bracket-creep",
    category: "RMD",
    law: "SECURE 2.0 Act §107 — IRS Uniform Lifetime Table",
    priority: "yellow",
    condition: ({ params, currentYear }) => {
      const rmdAge = resolveRmdAge(params);
      const preTax = preTaxTotal(params);
      const yearsLeft = rmdAge - params.currentAge;
      if (yearsLeft <= 0 || preTax <= 0) return false;
      // Divisor at the RMD START age (not today's age — the IRS tables aren't even
      // defined below 72, so RMD_DIV[currentAge] would be undefined → NaN for the
      // pre-retirement users this card is aimed at).
      const projectedRMD = preTax / rmdDivisorAt(params, rmdAge);
      return projectedRMD > 50_000;
    },
    action: "First RMD would land in a higher bracket",
    // Uses today's pre-tax balance on purpose, not a balance grown forward to
    // rmdAge — everything else in this file reads raw current params, and
    // reimplementing portfolio compounding here is exactly the kind of copy
    // that drifts from the real engines. Copy states the basis plainly instead
    // of pretending it's a forecast.
    reason: ({ params }) => {
      const preTax = preTaxTotal(params);
      const rmdAge = resolveRmdAge(params);
      const projectedRMD = (preTax / rmdDivisorAt(params, rmdAge))
        .toLocaleString("en-US", { maximumFractionDigits: 0 });
      const bal = Math.round(preTax).toLocaleString("en-US");
      return `If your pre-tax balance stayed at today's $${bal}, your first RMD at age ${rmdAge} would be ~$${projectedRMD}/yr. The actual RMD will be larger if the account keeps growing. Converting to Roth now reduces future tax drag.`;
    },
    deadline: ({ params, currentYear }) =>
      `Before age ${resolveRmdAge(params)}`,
  },

  // ── YELLOW ─────────────────────────────────────────────────────────────────

  {
    id: "fafsa-window",
    category: "FAFSA/CSS",
    // No `law` field on purpose. The old one said "Higher Education Act — CSS
    // Profile lookback", which asserts two different things as one: the HEA
    // governs Title IV aid (FAFSA, prior-prior-year income), while the CSS
    // Profile is a College Board product, not federal law. Optional field —
    // absent beats wrong.
    priority: "yellow",
    condition: ({ assumptions, currentYear }) =>
      (assumptions?.fafsaEndYear || 0) >= currentYear,
    action: "Minimize AGI — FAFSA years active",
    // Points at the College tab rather than naming a bracket. The engine cannot
    // price the aid cost itself (buildCollegeAnalysis needs the children and
    // the plan, and lives in src/forecast/), and when SAI already exceeds the
    // cost of attendance there is no aid to lose — so "cap at 12%" was advice
    // that could be wrong for the household reading it.
    reason: ({ assumptions }) =>
      `CSS/FAFSA through ${assumptions.fafsaEndYear} — see the College tab for the aid cost of a conversion`,
    deadline: ({ assumptions }) => `Spring ${assumptions.fafsaEndYear}`,
  },
  {
    id: "portfolio-underfunded-75",
    category: "Savings",
    priority: "yellow",
    condition: ({ params, mc }) => {
      // Only fire when MC has been run and success rate is below 85%
      // Suppresses when the plan is healthy regardless of funding ratio vs goal
      if (!mc) return false;
      return mc.rate >= 0.70 && mc.rate < 0.85;
    },
    action: "Increase contributions or reduce spend",
    reason: ({ params, assumptions, mc }) => {
      const fmt = v => `$${Math.round(v).toLocaleString()}`;
      const rate = (mc.rate * 100).toFixed(1);
      // See the same fix in "portfolio-critical-low" above — selectPortfolioAtAge,
      // and null/missing distinguished from a genuine $0 rather than `&&`-testing
      // a value that could legitimately be 0.
      const p25 = selectPortfolioAtAge(mc, params.retireAge, { retireAge: params.retireAge, pct: "p25" });
      const p50 = selectPortfolioAtAge(mc, params.retireAge, { retireAge: params.retireAge, pct: "p50" });
      const goal = assumptions?.portfolioGoal || 1_000_000;
      const pct = params.port > 0 && goal > 0 ? Math.round(params.port / goal * 100) : null;

      let msg = `MC success rate ${rate}% — below the 85% threshold. `;
      if (p50 != null && p25 != null) {
        msg += `At retirement (age ${params.retireAge}): median path ${fmt(p50)}, but the 25th-percentile scenario (worst 1-in-4 outcome) reaches only ${fmt(p25)}. `;
      }
      msg += `Boost contributions, delay retirement, or trim spending to close the gap.`;
      if (pct !== null) msg += ` Portfolio is currently ${pct}% toward your ${fmt(goal)} Reassess goal.`;
      return msg;
    },
    deadline: ({ params }) =>
      params.retireAge > params.currentAge
        ? `${params.retireAge - params.currentAge} yr${params.retireAge - params.currentAge !== 1 ? "s" : ""} to D-Day`
        : "Now",
  },
  {
    id: "mortgage-outlasts-retire",
    category: "Mortgage",
    priority: "yellow",
    condition: ({ assumptions, retireYear }) =>
      assumptions?.mortgagePayoffYear > retireYear,
    action: "Mortgage outlasts retirement date",
    reason: ({ assumptions }) =>
      `Payoff ${assumptions.mortgagePayoffYear} — balance remains at D-Day`,
    deadline: "Pre-retirement",
  },
  {
    id: "hsa-low",
    category: "HSA",
    law: "IRS Rev. Proc. — HSA triple tax advantage",
    priority: "yellow",
    condition: ({ params }) => hsaTotal(params) < 50_000,
    action: "Maximize HSA contributions",
    reason: ({ params }) =>
      `Current HSA $${hsaTotal(params).toLocaleString()} — triple tax advantage (deduct, grow, withdraw tax-free for medical)`,
    deadline: "Each year",
  },
  {
    id: "roth-low",
    category: "Roth",
    law: "IRC §408A — Roth IRA",
    priority: "yellow",
    condition: ({ params }) => rothPct(params) < 0.25,
    action: "Roth balance low — conversion needed",
    reason: ({ params, currentYear }) => {
      const rmdAge = resolveRmdAge(params);
      return `${(rothPct(params) * 100).toFixed(0)}% Roth — target 40%+ before RMDs (age ${rmdAge})`;
    },
    deadline: ({ params }) => `Ages ${params.retireAge}–${params.retireAge + 10}`,
  },
  {
    id: "bucket1-liquidity",
    category: "Liquidity",
    priority: "yellow",
    condition: ({ daysToRetire }) => daysToRetire < 1460,
    action: "Bucket 1 funding — confirm cash reserve",
    reason: ({ daysToRetire, params }) =>
      `D-Day in ${Math.ceil(daysToRetire / 365)} yrs — need 2yr expenses ($${Math.round(params.sp * 2).toLocaleString()}) liquid`,
    deadline: "1 year before D-Day",
  },
  {
    id: "ss-delay-check",
    category: "Social Security",
    law: "SSA — 8% delayed credit per year (ages 62–70)",
    priority: "yellow",
    condition: ({ params }) => params.ssAge > 64,
    action: "Confirm SS claiming age",
    reason: ({ params }) =>
      `Each year delayed = ~8% higher benefit — verify break-even at age ${params.ssAge}`,
    deadline: "Before retirement",
  },
  {
    id: "taxable-low",
    category: "Emergency Fund",
    priority: "yellow",
    condition: ({ params }) => taxableTotal(params) < 50_000,
    action: "Build emergency dry powder",
    reason: ({ params }) =>
      `$${taxableTotal(params).toLocaleString()} liquid taxable — sequence-of-returns risk in first 5 years`,
    deadline: "Now",
  },

  // ── GREEN ──────────────────────────────────────────────────────────────────

  {
    id: "mc-healthy",
    category: "Monte Carlo",
    priority: "green",
    condition: ({ mc }) => mc && mc.rate >= 0.90,
    action: "Plan on track — stay the course",
    reason: ({ mc }) =>
      `${(mc.rate * 100).toFixed(1)}% success — JL Collins would approve`,
    deadline: "Ongoing",
  },
  {
    id: "swr-conservative",
    category: "Withdrawal Rate",
    priority: "green",
    condition: ({ wrPct }) => wrPct <= 3.5,
    action: "Withdrawal rate conservative",
    reason: ({ wrPct }) => `${wrPct.toFixed(1)}% at retirement — strong margin of safety`,
    deadline: "Monitor",
  },
  {
    id: "mortgage-clear",
    category: "Mortgage",
    priority: "green",
    condition: ({ assumptions, retireYear }) =>
      assumptions?.mortgagePayoffYear > 0 && assumptions.mortgagePayoffYear <= retireYear,
    action: "Mortgage paid off before retirement",
    reason: ({ assumptions }) =>
      `Payoff ${assumptions.mortgagePayoffYear} — debt-free at D-Day`,
    deadline: "Done",
  },
  {
    id: "guardrails-healthy",
    category: "Guardrails",
    priority: "green",
    condition: ({ mc, wrPct }) => mc && mc.rate >= 0.85 && wrPct <= 4,
    action: "Guyton-Klinger guardrails healthy",
    reason: ({ params, wrPct }) =>
      `Floor $${(params.gkFloor || 0).toLocaleString()} · Ceiling $${(params.gkCeiling || 0).toLocaleString()} · WR ${wrPct.toFixed(1)}%`,
    deadline: "Monitor",
  },
  {
    id: "roth-healthy",
    category: "Roth",
    priority: "green",
    condition: ({ params }) => rothPct(params) >= 0.30,
    action: "Roth allocation healthy",
    reason: ({ params, currentYear }) => {
      const rmdAge = resolveRmdAge(params);
      return `${(rothPct(params) * 100).toFixed(0)}% Roth — reducing future RMD exposure at age ${rmdAge}`;
    },
    deadline: "Monitor",
  },
  {
    id: "portfolio-on-pace",
    category: "Savings",
    priority: "green",
    condition: ({ params, assumptions }) => {
      const goal = assumptions?.portfolioGoal || 1_000_000;
      return (params.port / goal) * 100 >= 85;
    },
    action: ({ params, assumptions }) => {
      const goal = assumptions?.portfolioGoal || 1_000_000;
      return `On pace for $${Math.round(goal).toLocaleString()} goal`;
    },
    reason: ({ params, assumptions }) => {
      const goal = assumptions?.portfolioGoal || 1_000_000;
      const pct = (params.port / goal) * 100;
      return `${pct.toFixed(0)}% funded · ${params.retireAge - params.currentAge} years remaining`;
    },
    deadline: "D-Day",
  },
  // ── WITHDRAWAL ORDER ────────────────────────────────────────────────────────

  {
    id: "irmaa-guard-off",
    category: "Medicare / IRMAA",
    priority: "yellow",
    condition: ({ params }) =>
      preTaxTotal(params) > 200_000 &&
      !params.irmaaGuard &&
      // Five years out, or already retired. A profile imported from JSON can
      // lack retireAge; treat that as retired now so the card still shows.
      (params.retireAge ?? params.currentAge) - params.currentAge <= 5 &&
      params.currentAge >= 55,
    action: "Enable IRMAA guard in Withdrawal Order settings",
    reason: ({ params }) => {
      const { rows } = irmaaTableFor(new Date().getFullYear());
      const usd = (n) => `$${Math.round(n).toLocaleString()}`;
      return `${usd(preTaxTotal(params))} pretax — unguarded withdrawals may cross Medicare IRMAA Tier 1 (${usd(rows[0].m)} MFJ), adding ${usd(rows[0].f)}–${usd(rows[rows.length - 1].f)}/yr in surcharges (Part B + D)`;
    },
    deadline: "Before age 63",
  },
  {
    id: "no-bracket-ceiling",
    category: "Tax",
    priority: "yellow",
    condition: ({ params }) =>
      preTaxTotal(params) > 300_000 &&
      (!params.withdrawalBracketTarget || params.withdrawalBracketTarget === "off"),
    action: "Set a pretax bracket ceiling in Withdrawal Order settings",
    reason: ({ params }) =>
      `$${Math.round(preTaxTotal(params)).toLocaleString()} pretax with no ceiling — naive ordering drains pretax first, pushing income into higher brackets and exhausting tax-deferred shelter early`,
    deadline: "At retirement",
  },
  {
    id: "roth-reserve-not-set",
    category: "Roth",
    priority: "yellow",
    condition: ({ params }) =>
      rothTotal(params) > 100_000 &&
      (params.rothEmergencyReserve || 0) === 0,
    action: "Set a Roth emergency reserve floor",
    reason: ({ params }) =>
      `$${Math.round(rothTotal(params)).toLocaleString()} Roth with no reserve — a bad sequence-of-returns year could force full Roth depletion, eliminating your only tax-free spending bucket`,
    deadline: "At retirement",
    steps: [
      "Go to the Withdrawal Schedule tab, Section 1 ('Where does each year's spending come from?')",
      "Find the 'Sourcing guardrails' strip above the waterfall table",
      "Set 'Keep Roth above $' to a floor that preserves a tax-free buffer for bad sequence-of-returns years",
      "Re-run Monte Carlo to confirm the floor doesn't materially reduce success probability",
    ],
  },
  {
    id: "smart-waterfall-inactive",
    category: "Withdrawal Order",
    priority: "yellow",
    condition: ({ params }) =>
      preTaxTotal(params) > 200_000 &&
      params.withdrawalStrategy !== "smart",
    action: "Consider Smart Waterfall withdrawal strategy",
    reason: ({ params }) => {
      const pretax = preTaxTotal(params);
      return `$${Math.round(pretax).toLocaleString()} pretax balance — naive ordering drains it first and pushes income into higher brackets. To enable: (1) Forecast sidebar → Withdrawal Strategy → select "📋 Smart Waterfall (Tax-Optimal)", then re-run Monte Carlo. (2) Profile → Assumptions → Withdrawal Order → configure your bracket ceiling and IRMAA guard. (3) Scenarios → 📋 Withdrawal Plan to compare Smart vs Naive lifetime taxes.`;
    },
    deadline: "At retirement",
  },

];

// ─── Evaluator ─────────────────────────────────────────────────────────────────

const PRIORITY_ORDER = { red: 0, yellow: 1, green: 2 };

/**
 * Run all rules against the given context.
 * Returns sorted array of action card objects.
 */
export function evaluateRules(ctx) {
  const currentYear = ctx.currentYear || new Date().getFullYear();
  const enriched = { ...ctx, currentYear };

  return RULES
    .filter(r => {
      try { return r.condition(enriched); }
      catch { return false; }
    })
    .map(r => {
      const priority = typeof r.priority === "function" ? r.priority(enriched) : r.priority;
      return {
        id: r.id,
        priority,
        category: r.category,
        law: r.law || null,
        action:   typeof r.action   === "function" ? r.action(enriched)   : r.action,
        reason:   typeof r.reason   === "function" ? r.reason(enriched)   : r.reason,
        deadline: typeof r.deadline === "function" ? r.deadline(enriched) : r.deadline,
        aiNote: null,
        aiGenerated: false,
      };
    })
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
}
