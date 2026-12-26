/**
 * buildWithdrawalWaterfall.js
 *
 * Tax-optimal withdrawal waterfall engine.
 * Runs two deterministic scenarios — "smart" (bracket-ceiling-capped pretax draws)
 * and "naive" (pretax first, no ceiling) — and returns per-year rows for both.
 *
 * Smart waterfall order per year:
 *   1. Fixed income (SS + annuity/rental)
 *   2. RMDs (forced from pretax)
 *   3. Cash / SGOV
 *   4. Taxable brokerage
 *   5. Pre-tax IRA/401k — STOP at withdrawalBracketTarget bracket ceiling
 *      (also capped at IRMAA tier-1 when irmaaGuard is enabled)
 *   6. Roth — last resort; rothEmergencyReserve floor is always maintained
 *   6.5 Roth conversion (smart scenario only) — a pinned conversionOverrides
 *      amount for this year, else fill remaining room to rothConversionTarget's
 *      bracket ceiling. Stacks on top of the Step-5 pretax draw as ordinary
 *      income for tax purposes (mirrors runMC's bracket-fill behavior).
 *   7. Tax calculation (ordinary income + conversion + IRMAA)
 *   8. Landmine detection (SS torpedo, IRMAA triggered, RMD active)
 */

import {
  progTax,
  idxB,
  irmaaCost,
  taxableSocialSecurity,
  computeHouseholdSS,
  TAX_BASE_YEAR,
  getStateBrackets,
  getRmdStartAge,
  FED_BRACKETS_2026_MFJ,
  FED_BRACKETS_2026_SINGLE,
  LTCG_BRACKETS_2026_MFJ,
  LTCG_BRACKETS_2026_SINGLE,
  NIIT_THRESHOLD_MFJ,
  NIIT_THRESHOLD_SINGLE,
  NIIT_RATE,
  getSeniorBonusDeduction,
  RMD_DIV,
} from "./buildRothExplorer.js";
// Table II (joint) divisors, keyed by BOTH ages — see jointRmdDivisor's
// IRS ">10 years younger" gate.
import { jointRmdDivisor } from "../data/jointRmdTable.js";
import { mortgageSchedule, mortgageAnnualPayments, computeOtherIncome, computeCashFlowEvents, spendingSmileFactor, expectedHealthcareShock } from "./expenses.js";
import { computeAcaSubsidy, acaMagi } from "./aca.js";
import { jobContributionsForYear } from "./contributions.js";
import { spouseAgeAt, personsAtLeastAge, spouseDeathOnPrimaryClock, filesJointlyAt, planEndAgeOnPrimaryClock, survivorAgeOnPrimaryClock, survivorIsPrimary, spouseAgeOffset } from "./ages.js";
import { earlyWithdrawalPenalty, detectEmployerPlan, ruleOf55SeparationQualifies, EARLY_PENALTY_RATE, EARLY_PENALTY_AGE } from "./earlyWithdrawal.js";
import { maxConversionUnderCap } from "./maxConversionUnderCap.js";
import { scheduleSpendForYear } from "./expenseImport.js";
import { expectedReturn } from "./expectedReturn.js";
import { resolveGlidepathSwitchAge } from "./glidepath.js";
import { taxableYieldSplit } from "./taxableYield.js";
import { preRetirementCost, drawFromSavings } from "../preRetirementCosts.js";

const BASE_YEAR = new Date().getFullYear();

// 2026 MFJ standard deduction base + age-65 bonus
const STD_DED_MFJ    = 32_200;
const STD_DED_SINGLE = 16_100;
const AGE_BONUS_MFJ    = 3_300;          // two filers over 65
const AGE_BONUS_SINGLE = 1_650;          // per filer, married
const AGE_BONUS_UNMARRIED = 2_050;       // Rev. Proc. 2025-32 §.14(3): unmarried, not a surviving spouse

// 2026 IRMAA Tier-1 MAGI ceiling, inflation-adjusted in engine
const IRMAA_TIER1_2026_MFJ    = 218_000;
const IRMAA_TIER1_2026_SINGLE = 109_000;

// Guyton-Klinger CPI pass-through cap (original GK paper). Must match
// App.jsx's GK_INFLATION_CAP exactly — kept as a separate named constant here
// since this engine does not import from App.jsx.
const GK_INFLATION_CAP = 0.06;

// Bracket ceilings as taxable income (post std-deduction), 2026, inflation-indexed
const BRACKET_CEILINGS_MFJ    = { "10": 24_800, "12": 100_800, "22": 211_400, "24": 403_550, "32": 512_450, "35": 768_700, "37": Infinity, "irmaa": 218_000 };
const BRACKET_CEILINGS_SINGLE = { "10": 12_400, "12": 50_400,  "22": 105_700, "24": 201_775, "32": 256_225, "35": 640_600, "37": Infinity, "irmaa": 109_000 };

/**
 * `spouseAge` (null when unknown) gives the age-65 add-on per filer, matching
 * App.jsx's getStandardDeduction. AGE_BONUS_MFJ is two people's add-on, and it
 * used to get granted in full the moment the primary turned 65 — so a couple
 * with a 10-year gap got handed the younger spouse's $1,650 a decade early.
 * null reproduces that old behavior exactly, for profiles with no spouse
 * birthdate.
 */
export function stdDed(age, isMFJ, inflFactor, spouseAge = null) {
  const base    = isMFJ ? STD_DED_MFJ : STD_DED_SINGLE;
  const perHead = isMFJ ? AGE_BONUS_SINGLE : AGE_BONUS_UNMARRIED;
  const seniors = personsAtLeastAge(age, spouseAge, isMFJ, 65);
  return Math.round((base + seniors * perHead) * inflFactor);
}

function bracketCeiling(target, isMFJ, inflFactor) {
  if (!target || target === "off") return Infinity;
  const tbl = isMFJ ? BRACKET_CEILINGS_MFJ : BRACKET_CEILINGS_SINGLE;
  const base = tbl[target] ?? tbl["22"];
  return base === Infinity ? Infinity : Math.round(base * inflFactor);
}

/**
 * Realized capital gain from a taxable-brokerage draw, using average-cost
 * basis tracking (not per-lot). g = draw × (1 − basis/balance) — the fraction
 * of the account that is unrealized gain. Guards balance<=0/basis>=balance.
 * A local copy of App.jsx's identical helper — this module does not import
 * from App.jsx.
 */
function realizedGainFor(draw, balance, basis) {
  if (!draw || draw <= 0 || !balance || balance <= 0) return 0;
  const frac = Math.max(0, 1 - (basis || 0) / balance);
  return draw * frac;
}

/**
 * Grows a profile's account balances from currentAge to retireAge using the
 * same per-bucket rates buildWithdrawalWaterfall uses (gr for pretax/roth/
 * taxable, a conservative cashGr for cash/HSA). Exported so other views
 * (e.g. the deterministic schedule's "Portfolio at Retirement" metric) agree
 * with the waterfall's own starting balances instead of re-deriving them.
 * @returns {{ pretax0: number, roth0: number, taxable0: number, cash0: number, total: number, taxableBasis0: number }}
 */
/**
 * The retirement age the projection should actually start from.
 *
 * Every engine walks the drawdown as `age = retireAge … endAge` and maps it to
 * calendar years via `BASE_YEAR + (age - currentAge)`. Account balances are
 * always today's balances. So if someone is already retired and enters the
 * age they actually retired at — say 67 today, retired at 65 — the projection
 * starts two years in the past and draws two extra years of spending out of a
 * balance that already lived through them. The plan looks worse than it is,
 * and the year-by-year table shows years that already happened.
 *
 * Clamping to currentAge makes "I retired at 65 and I'm 67" and "I'm retiring
 * now" the same projection, which is correct: both draw from today's money
 * starting today. Anyone still entering a future retireAge is unaffected.
 *
 * @returns {number} max(retireAge, currentAge), or retireAge when either is
 *   not a finite number (callers handle the null case themselves).
 */
/**
 * The Guyton-Klinger reference withdrawal rate for a given year.
 *
 * GK compares this year's withdrawal rate against a baseline and raises
 * spending 10% when it falls 20% below (Prosperity Rule) or cuts 10% when it
 * rises 20% above (Capital Preservation). In the 2006 paper the baseline is
 * the initial withdrawal rate, fixed at retirement, and that works there
 * because the paper has no outside income, so the ratio only moves when the
 * portfolio moves.
 *
 * AiRA nets income out of the numerator (otherwise a retiree whose SS starts
 * at retirement trips a bogus cut every year). That means the signal moves
 * when income changes too, not just the portfolio — so a pension rising on
 * schedule looked just like investment outperformance and kept firing the
 * Prosperity Rule. A user hit this: a pension that grew $1,135/yr added
 * ~$637k of extra lifetime income but lowered their ending balance and their
 * success rate, because about 62% of that income got quietly absorbed into
 * automatic 10% spending raises. A $1,135 income bump could trigger a $9,000
 * spending raise, and it compounded every year.
 *
 * The fix is to re-baseline the reference every year against the same
 * income, so scheduled income cancels out of both sides of the comparison
 * and only portfolio deviation moves the guardrails. At year 0 this is
 * identical to the old static initialWR, so nothing else changes.
 *
 * Baseline = "what my rate would be this year if the portfolio had merely
 * kept pace with inflation and I spent my original plan."
 */
export function gkReferenceWR({ plannedSpend, cumInfl = 1, incomeOffset = 0, fixedCosts = 0, portAtRetire }) {
  const denom = (portAtRetire || 0) * (cumInfl || 1);
  if (!Number.isFinite(denom) || denom <= 0) return 0;
  const baselineNeed = Math.max(0, (plannedSpend || 0) * (cumInfl || 1) - (incomeOffset || 0)) + (fixedCosts || 0);
  return baselineNeed / denom;
}

export function effectiveRetireAge(retireAge, currentAge) {
  const r = Number(retireAge);
  const c = Number(currentAge);
  if (!Number.isFinite(r) || !Number.isFinite(c)) return retireAge;
  return Math.max(r, c);
}

export function accumulateToRetirement(params = {}) {
  const {
    currentAge, retireAge, accounts = [], preRetireEq = 91, postRetireEq = 70,
    cashRealReturn, gr: grParam, taxableBasisPct = 70,
    // Annual contribution streams. These used to be ignored entirely, so this
    // engine reported a retirement portfolio with zero savings added —
    // understating balances for anyone still working, and contradicting the
    // docstring's promise that it agrees with runMC's starting balances.
    //
    // `contrib` / `employerContrib` / `rothContrib` are not destructured here
    // on purpose: they're job-bound and now read through
    // jobContributionsForYear(params, age), which also decides whether the
    // spouse is still working. Pulling them out again as locals would just
    // reintroduce the "one loop forgot the rule" drift this avoids.
    hsaContrib = 0, taxableContrib = 0,
    // One-off inflow events (inheritance, home sale, pension lump sum) that
    // land before retirement. Previously only the retirement loops processed
    // cashFlowEvents, so a lump sum arriving in an accumulation year got
    // silently dropped from every projection — a user testing a $1M future
    // inheritance saw their numbers not move at all.
    cashFlowEvents = [], inf = 2.5,
    // Optional flat pre-retirement return, percent per year (Assumptions tab /
    // Stress Lab "Return until retirement"). Not destructured anywhere else on
    // purpose — read through the one parser below so a blank field cannot be
    // silently read as 0%.
    preRetireReturn,
  } = params;
  // This function only models the pre-retirement accumulation phase, so
  // preRetireEq normally drives the growth rate here. The one exception is
  // someone who de-risks before they retire (glidepathSwitchAge < retireAge)
  // — those years need postRetireEq, or this engine's portfolio-at-retirement
  // would exceed runMC's, which switches per age.
  const glideSwitchAge = resolveGlidepathSwitchAge(params);
  const grFor  = (age) => grParam ?? (expectedReturn(age < glideSwitchAge ? preRetireEq : postRetireEq) / 100);
  // Cash growth honors the profile's "Cash return" field — the same value
  // runMC applies to the cash bucket ((p.cashRealReturn ?? 3.0)/100). This
  // used to be a hardcoded 0.045 that silently ignored the user's setting, so
  // the profile field changed the Monte Carlo but never this engine.
  const cashGr = (cashRealReturn ?? 3.0) / 100;
  // Flat pre-retirement return, as a rate, or null when the field is not set.
  // Blank, missing and unparseable all mean "not set" (today's behavior).
  // The explicit `=== ""` test matters: Number("") is 0, so without it an
  // empty box would read as "0% growth" and freeze every balance at today's.
  // Mirrors App.jsx's flatPreRetReturn() — the two must agree, or the
  // Withdrawal Plan tab and the Monte Carlo beside it disagree about the
  // same plan (this is the field that exists to make them agree).
  const flatPreRetGr = (() => {
    const v = preRetireReturn;
    if (v === "" || v == null || !Number.isFinite(Number(v))) return null;
    return Number(v) / 100;
  })();

  let pretax0 = 0, roth0 = 0, taxable0 = 0, cash0 = 0, hsa0 = 0;
  for (const a of accounts) {
    const bal = a.balance || 0;
    if      (a.category === "pretax")  pretax0  += bal;
    else if (a.category === "roth")    roth0    += bal;
    else if (a.category === "taxable") taxable0 += bal;
    // HSA grows at the equity glidepath rate below, same as pretax/roth/taxable
    // — it was previously lumped into cash0 and grown at the safe cashGr rate,
    // silently understating every user's HSA balance through accumulation.
    else if (a.category === "hsa")     hsa0     += bal;
    else                               cash0    += bal; // cash (and any unrecognized category)
  }

  // Basis is a % of today's taxable balance (before the accumulation growth
  // below) — growth is unrealized gain, so the basis fraction shrinks by
  // retirement even though no dollar of basis has been consumed by a draw yet.
  let taxableBasis0 = taxable0 * (Math.max(0, Math.min(100, taxableBasisPct)) / 100);

  const accYrs = Math.max(0, (retireAge ?? 0) - (currentAge ?? 0));
  // Same draw order runMC uses for a pre-retirement cost (owner ruling, 2026-12-24).
  const accDrawOrder = resolveDrawOrder(params.orderingMode, params.withdrawalOrder);
  for (let y = 0; y < accYrs; y++) {
    const gr = flatPreRetGr ?? grFor((currentAge ?? 0) + y);
    // When the flat rate is set it replaces the cash rate too: runMC applies
    // one `ret` to all four of its buckets in these years (cash included), and
    // "*0 with no contributions == today's balance*" is only true if it does.
    // Unset keeps cash on the profile's own cash return, i.e. today exactly.
    const cGr = flatPreRetGr ?? cashGr;
    pretax0  *= (1 + gr);
    roth0    *= (1 + gr);
    taxable0 *= (1 + gr);
    hsa0     *= (1 + gr);
    cash0    *= (1 + cGr);
    // Same bucket routing as runMC's accumulation loop — grow first, then add
    // the year's contributions, so a contribution doesn't earn a return in the
    // year it was made.
    //
    // Job-bound streams come from the shared jobContributionsForYear helper,
    // which decides whether the spouse is still working this year. `params`
    // (not the destructured locals) is passed through because the helper
    // needs spouse{} and the primary's own streams together.
    const jc = jobContributionsForYear(params, (currentAge ?? 0) + y);
    pretax0  += jc.pretax;
    hsa0     += hsaContrib;
    roth0    += jc.roth;
    taxable0 += taxableContrib;
    // After-tax dollars in, so basis rises one-for-one (growth is unrealized).
    taxableBasis0 += taxableContrib;
    // One-off inflows landing this pre-retirement year get deposited into
    // their bucket, like contributions (they don't earn a return in the year
    // they arrive). The retirement loop starts at BASE_YEAR + accYrs, so an
    // event fires in exactly one of the two phases, never both.
    const ev = computeCashFlowEvents(cashFlowEvents, BASE_YEAR + y, inf, BASE_YEAR);
    if (ev.inflow > 0) {
      pretax0  += ev.byBucket.pretax || 0;
      roth0    += ev.byBucket.roth   || 0;
      cash0    += ev.byBucket.cash   || 0;
      const taxableIn = ev.byBucket.taxable || 0;
      taxable0 += taxableIn;
      // Already-taxed (or stepped-up) money arrives as basis.
      taxableBasis0 += taxableIn;
    }
    // A planned one-off cost before retirement is a withdrawal from savings,
    // taken in the year it falls, after that year's growth and contributions
    // (owner ruling, 2026-12-24). Same two helpers runMC uses, so the forecast
    // and this engine cannot drift. `hsa0` is separate here and is never
    // spent: cash only is passed, and the buckets stop at 0. Pre-retirement
    // tax and early-withdrawal penalties are not modelled, so a taxable
    // inflow above arrives gross.
    const cost = preRetirementCost(cashFlowEvents, BASE_YEAR + y, inf, BASE_YEAR);
    if (cost > 0) {
      const after = drawFromSavings(
        { pretax: pretax0, roth: roth0, taxable: taxable0, cash: cash0, taxableBasis: taxableBasis0 },
        cost,
        accDrawOrder
      );
      pretax0 = after.pretax;
      roth0 = after.roth;
      taxable0 = after.taxable;
      cash0 = after.cash;
      taxableBasis0 = after.taxableBasis;
    }
  }

  // HSA is folded into cash0 only here, at the boundary — every downstream
  // consumer (draw order, tax logic, the deterministic table) still sees a
  // single cash0 number and needs no changes; only the growth rate HSA earned
  // on the way here changed.
  const cash0Total = cash0 + hsa0;
  return { pretax0, roth0, taxable0, cash0: cash0Total, total: pretax0 + roth0 + taxable0 + cash0Total, taxableBasis0 };
}

// The four drawable buckets, in canonical order. Shared so runMC and this
// engine resolve a user's account draw order the same way (no cross-engine
// drift).
export const WITHDRAWAL_BUCKETS = ["cash", "taxable", "pretax", "roth"];

// The naive ("No plan") comparison scenario isn't user-configurable on
// purpose: it always drains pre-tax first, uncapped — the common-default
// baseline the smart plan gets measured against. Named so it's obvious this
// one doesn't go through the resolver below.
export const NAIVE_DRAW_ORDER = ["pretax", "cash", "taxable", "roth"];

/**
 * Resolve the account draw order from the profile's orderingMode.
 *   "tax_reactive" (default) → cash → taxable → pre-tax → Roth (today's behavior)
 *   "pretax_first"           → pre-tax → cash → taxable → Roth
 *   "custom"                 → the user's `withdrawalOrder`, sanitized to a full
 *                              permutation (invalid/dupes dropped, missing appended)
 * Ordering is orthogonal to the guardrails — the bracket cap / IRMAA guard
 * attach to the pre-tax step and the reserve floor to the Roth step wherever
 * each lands in the returned order.
 */
export function resolveDrawOrder(orderingMode, withdrawalOrder) {
  if (orderingMode === "custom" && Array.isArray(withdrawalOrder)) {
    const seen = new Set();
    const out = [];
    for (const b of withdrawalOrder) {
      if (WITHDRAWAL_BUCKETS.includes(b) && !seen.has(b)) { seen.add(b); out.push(b); }
    }
    for (const b of WITHDRAWAL_BUCKETS) if (!seen.has(b)) out.push(b);
    return out;
  }
  if (orderingMode === "pretax_first") return ["pretax", "cash", "taxable", "roth"];
  // Anything else (including a "three_bucket" value left in a profile saved
  // before v1.2.129 removed that mode) resolves to the tax_reactive default.
  return ["cash", "taxable", "pretax", "roth"];
}

/**
 * Migrate a saved profile off the removed "three_bucket" ordering mode.
 *
 * Removing an enum value does not throw — every `=== "three_bucket"` test just
 * goes false and the app quietly runs a different plan than the one the user
 * picked. resolveDrawOrder above already degrades safely (its terminal return
 * is the tax_reactive order, which is what three_bucket resolved to anyway),
 * but the Account draw order radio group would render with NOTHING selected,
 * since no option matches the saved value. So rewrite it at the two points a
 * profile enters the app: localStorage load and JSON import.
 *
 * No user-facing migration notice, unlike migrateWithdrawalStrategy — that one
 * announces itself because a retired spend rule genuinely changes the plan.
 * This does not: the asset-location half of three_bucket was measured to be a
 * bit-for-bit no-op (Bucket 2 and Bucket 3 both resolved to postRetireEq, which
 * is the portfolio-wide retirement return, and cash already earned
 * cashRealReturn in every mode), leaving only the Bucket 2 -> Bucket 1 yield
 * sweep, worth about 0.1% of terminal portfolio on a mixed test profile.
 */
export function migrateOrderingMode(profile) {
  if (!profile || typeof profile !== "object") return profile;
  if (profile.orderingMode !== "three_bucket") return profile;
  return { ...profile, orderingMode: "tax_reactive" };
}

/**
 * Main export.
 * @param {object} params — full AiRA profile object
 * @returns {{ smart: ScenarioResult, naive: ScenarioResult, summary: Summary }}
 */
export function buildWithdrawalWaterfall(params = {}) {
  const {
    currentAge,
    endAge       = 90,
    sp: baseSp   = 80_000,
    // ssAge/ssb/ssCola aren't in this destructure — computeHouseholdSS(params, age)
    // reads them (and spouse.*) directly off the full params object instead.
    ab           = 0,
    abEndYear    = null,
    // Default matches BLANK_PROFILE.abGrowth in App.jsx. This used to be
    // missing here, which is why this engine silently hardcoded 1.03 growth.
    abGrowth     = 3.0,
    // Who pays the conversion tax. "from_conversion" withholds it out of the
    // transfer; anything else pays from real tracked buckets (taxable -> cash ->
    // pretax). Default matches BLANK_PROFILE.
    taxFunding   = "from_taxable",
    inf          = 2.5,
    accounts     = [],
    filingStatus = "mfj",
    stateOfResidence = "NJ",
    twoHousehold = false,
    dob,
    birthYear,
    rmdStartAge,
    useJointRmdTable = false,
    gkFloor      = 48_000,
    gkCeiling    = 115_000,
    // New waterfall fields
    withdrawalBracketTarget = "22",
    irmaaGuard           = false,
    ssTorpedoGuard       = false,
    rothEmergencyReserve = 0,
    rothConversionTarget = "off",
    conversionOverrides  = [],
    // Account draw order (orthogonal to distribution + guardrails). Default
    // "tax_reactive" reproduces the original cash→taxable→pretax→Roth sequence.
    orderingMode    = "tax_reactive",
    withdrawalOrder = ["cash", "taxable", "pretax", "roth"],
    preRetireEq = 91,
    postRetireEq = 70,
    cashRealReturn,
    gr: grParam,
    taxableBasisPct = 70,
    // Annual yield tax drag (default off — 0 reproduces today's behavior
    // exactly, since yieldAmount is 0 regardless of the split). See
    // taxableYield.js header for why this exists: growth was previously
    // ALL deferred to LTCG-at-withdrawal, which is wrong for the interest/
    // dividend portion of a real taxable account — that's taxed annually
    // whether or not it's reinvested.
    taxableYieldPct = 0,
    taxableYieldOrdinaryPct = 50,
    // Annual contribution streams, forwarded to accumulateToRetirement so this
    // engine's starting balances match runMC's for a user still working.
    contrib = 0,
    employerContrib = 0,
    hsaContrib = 0,
    taxableContrib = 0,
    rothContrib = 0,
    // Real-world cash needs/income — same fields runMC uses for `need`
    mortBalance = 0,
    mortRate,
    mortStart,
    mortTerm,
    mortExtra,
    housingType = "own",
    annualRent  = 0,
    propIncome  = 0,
    carveouts   = [],
    cashFlowEvents = [],
    smile          = true,
    hcShockAge, hcProb, hcMin, hcMax,
    otherIncomes = [],
    spSchedule   = null,
    retireAge: retireAgeRaw,
    // IRC §72(t) exceptions. Both default off: the penalty is the law, and an
    // exception is something the user has to affirm, not something the app
    // assumes on their behalf.
    ruleOf55     = false,
    sepp72t      = false,
    sepp72tStartAge = null,
  } = params;

  // Fraction of pre-tax money sitting in a former-employer plan — the only
  // part Rule of 55 can reach. Detected from account names (the account model
  // has no 401k/IRA subtype); someone who mislabels a rollover IRA gets the
  // wrong answer, which is the tradeoff we accept rather than adding a new
  // field to every account.
  const ruleOf55Share = detectEmployerPlan(params.accounts).share;

  // Already-retired users: see effectiveRetireAge. Every use below has to be
  // the clamped value, or the projection replays years that already happened.
  const retireAge = effectiveRetireAge(retireAgeRaw, currentAge);

  // Calendar-year Rule-of-55 test, computed once. Separation in or after the
  // year the employee turns 55 qualifies; `retireAge >= 55` was stricter than
  // the statute and charged a penalty the taxpayer doesn't actually owe.
  const ruleOf55Ok = ruleOf55SeparationQualifies({
    dob: params.dob, birthYear: params.birthYear,
    currentAge: params.currentAge, retireAge,
  });

  if (currentAge == null || retireAgeRaw == null) {
    const empty = { rows: [], totalTax: 0, finalPretax: 0, finalRoth: 0, finalCash: 0, finalTaxable: 0 };
    return { smart: empty, naive: empty, summary: emptySummary() };
  }

  const isMFJ      = filingStatus !== "single";
  // The spouse's age in the year the primary is `a` — null when unknown,
  // which reproduces the pre-spouse-DOB behavior. Hoisted so the tax closure
  // and the sourcing/conversion blocks all read one derivation of the second
  // person's clock. Only per-person amounts consume it today: the age-65
  // standard deduction add-on and the OBBBA senior bonus.
  const spAgeAt    = (a) => spouseAgeAt(params, a);
  const infR       = inf / 100;
  // Expected growth now derives from the same equity-glide formula runMC's
  // portReturn uses (expectedReturn(eqPct), shared via ./expectedReturn.js)
  // instead of a hardcoded flat 7% that ignored preRetireEq/postRetireEq
  // entirely. An explicit gr override (grParam) still wins for either phase,
  // for backward compatibility with callers/tests that pin a specific rate.
  const preGr      = grParam ?? (expectedReturn(preRetireEq) / 100);
  const postGr     = grParam ?? (expectedReturn(postRetireEq) / 100);
  // Age the mix shifts pre→post. Defaults to the (effective) retirement age,
  // which is what this engine's loop assumed all along — see engine/glidepath.js.
  const glideSwitchAge = resolveGlidepathSwitchAge({ ...params, retireAge });
  // Cash growth honors the profile's "Cash return" field — the same value
  // runMC applies ((p.cashRealReturn ?? 3.0)/100). Used to be a hardcoded
  // 0.045 that ignored the user's setting entirely (the profile field
  // changed the Monte Carlo but never this tab).
  const cashGr     = (cashRealReturn ?? 3.0) / 100;
  const retireYear = BASE_YEAR + (retireAge - currentAge);
  const rmdAge     = (typeof rmdStartAge === "number" && rmdStartAge > 0)
    ? rmdStartAge
    : getRmdStartAge({ dob, birthYear, currentAge });

  /* The widow's penalty — filing status changes over time.
   *
   * Filing status used to be a constant read by about two dozen places here:
   * federal brackets, the standard deduction, the bracket ceiling, SS
   * taxation, LTCG brackets, the NIIT threshold, the IRMAA tier, the senior
   * bonus, the joint-RMD gate and state brackets. So the survivor's tax bill
   * couldn't be modeled at all, even though the tax hit on a survivor usually
   * exceeds the benefit they lose — brackets narrow, the standard deduction
   * roughly halves, IRMAA tiers halve and the senior bonus halves, against a
   * barely-reduced RMD on an unchanged portfolio.
   *
   * `spouse.deathAge` is the spouse's own age at death, so it has to be moved
   * onto the primary's clock (the only clock the loop walks) with the same
   * age offset the spouse's Social Security uses.
   *
   * MFJ is kept through the year of death and Single applies from the year
   * after: a surviving spouse may file jointly for the tax year in which
   * their spouse died (IRS Pub 501). Filing Single from the death year itself
   * would overstate tax by one year. (Qualifying-surviving-spouse status,
   * which extends MFJ rates for two more years, requires a dependent child
   * and isn't modeled here — it doesn't apply to the retiree case this tool
   * serves.)
   *
   * deathAge null/absent means survivorFrom is Infinity, so mfjAt stays
   * constant — the same behavior every existing profile already has.
   */
  const survivorFrom = spouseDeathOnPrimaryClock(params);
  const planEnd      = planEndAgeOnPrimaryClock(params, endAge);

  /* After the first death, per-person milestones belong to whoever is alive.
   *
   * Before the death the household has two ages and personsAtLeastAge counts
   * both. After it there's one person, and if the spouse is the survivor
   * their age is the primary's shifted by the gap. Keeping the primary's age
   * here would grant a dead partner's age-65 standard-deduction add-on,
   * charge Medicare from their 65th, and force RMDs on their birth year — to
   * a survivor who may be a decade younger.
   */
  const perPersonAgeAt = (a) => (isSurvivorAt(a) ? survivorAgeOnPrimaryClock(params, a) : a);

  /* The age on the primary's clock at which RMDs begin.
   *
   * Normally the primary's own SECURE 2.0 age. But a surviving spouse who
   * inherits an IRA may treat it as their own, so RMDs restart on their age
   * — which for a younger survivor is years later. Modeling the dead
   * partner's clock instead would force taxable income (and the tax on it)
   * up to a decade too early.
   */
  const rmdStartOnPrimaryClock = (() => {
    if (survivorIsPrimary(params)) return rmdAge;
    const off = spouseAgeOffset(params);
    const spouseRmdAge = getRmdStartAge({
      dob: params.spouse?.dob, birthYear: params.spouse?.birthYear,
      currentAge: params.spouse?.currentAge,
    });
    // Before the death the primary is alive and their own RMDs apply; after it
    // the survivor's do. rmdAgeAt below picks whichever governs in a given year.
    return spouseRmdAge + off;
  })();
  const rmdAgeAt = (a) => (isSurvivorAt(a) ? rmdStartOnPrimaryClock : rmdAge);
  const mfjAt = (a) => filesJointlyAt(params, a);
  /** True once the primary is filing as a survivor (the year after the death). */
  const isSurvivorAt = (a) => a > survivorFrom;

  const fedBaseAt  = (a) => (mfjAt(a) ? FED_BRACKETS_2026_MFJ : FED_BRACKETS_2026_SINGLE);
  const stateBrAt  = (a) => (twoHousehold ? null : getStateBrackets(stateOfResidence, mfjAt(a)));

  // ── ACA marketplace premiums before Medicare ──────────────────────────────
  // Off unless a benchmark premium is supplied: there is no defensible default,
  // and inventing one would price a plan the user never entered.
  //
  // shortcut: the premium is priced on the FIRST pass's MAGI and charged flat in
  // the second (see the two-pass block at the bottom). Pretax draws raise MAGI,
  // so pass 2's MAGI moves a little. Upgrade when the premium is solved inside
  // the year's fixed point.
  const acaBenchToday  = Math.max(0, Number(params.acaBenchmarkPremium) || 0);
  const acaCliffReturns = params.acaCliffReturns !== false;
  const ACA_MEDICARE_AGE = 65;

  /**
   * Members under 65 — a 66-year-old with a 62-year-old spouse still buys a plan.
   * The self term runs on `perPersonAgeAt`, not `a`: after the first death `a` is
   * the primary's clock, so a 60-year-old survivor was charged nothing while a
   * 70-year-old survivor was charged for a plan nobody was buying.
   */
  const acaCoveredAt = (a) => (perPersonAgeAt(a) < ACA_MEDICARE_AGE ? 1 : 0)
    + (mfjAt(a) && spAgeAt(a) < ACA_MEDICARE_AGE ? 1 : 0);
  /** Benchmark for the covered fraction of the tax household, in that year's dollars. */
  const acaBenchAt = (a, iF) => {
    const heads = mfjAt(a) ? 2 : 1;
    const covered = acaCoveredAt(a);
    return covered ? acaBenchToday * iF * (covered / heads) : 0;
  };
  /** Net premium after the credit, given a MAGI. Pure; used by both passes. */
  const acaNetPremiumAt = (a, iF, yr, magiNow) => {
    if (acaBenchToday <= 0) return { premium: 0, bench: 0 };
    const bench = acaBenchAt(a, iF);
    if (!bench) return { premium: 0, bench: 0 };
    const sub = computeAcaSubsidy({
      magi: magiNow, householdSize: mfjAt(a) ? 2 : 1, state: stateOfResidence,
      benchmarkPremium: bench, year: yr, cliffReturns: acaCliffReturns, inflationPct: inf,
    });
    return { premium: Math.round(sub.netPremium), bench: Math.round(bench) };
  };


  // Pinned per-year conversion amounts from the Conversion Plan tab (calendar year → $).
  const overrideMap = new Map();
  for (const o of conversionOverrides) {
    overrideMap.set(Number(o.year), Number(o.amount) || 0);
  }

  // Initialize buckets from accounts, grown to retirement.
  // Accumulation (pre-retirement) phase normally uses preGr. We pass the
  // glide inputs rather than a pinned rate so a switch age set before
  // retirement is honored year-by-year; an explicit grParam override still
  // wins for both phases (grParam is forwarded as `gr` only when the caller
  // supplied one — passing preGr unconditionally would re-pin it and defeat
  // the glide).
  const { pretax0, roth0, taxable0, cash0, taxableBasis0 } = accumulateToRetirement({
    currentAge, retireAge, accounts, cashRealReturn, taxableBasisPct,
    preRetireEq, postRetireEq, glidepathSwitchAge: glideSwitchAge,
    ...(grParam != null ? { gr: grParam } : {}),
    contrib, employerContrib, hsaContrib, taxableContrib, rothContrib,
    cashFlowEvents, inf,
  });

  // Pre-compute the actual annual mortgage cash cost per calendar year (incl.
  // extra payments and the partial payoff year) — housing cost is part of
  // "need" for every year the mortgageSchedule reports a payment, mirroring
  // runMC/simulateDeterministicWithStrategy's mortByYear map.
  let mortByYear = new Map();
  if (mortBalance > 0) {
    // 0 is a legitimate rate (a 0% family/employer loan): `mortRate || 6.5`
    // treated it as "missing" and silently priced the loan at 6.5%. Only an
    // absent value may take the default, hence `??`.
    const ms = mortgageSchedule(mortBalance, mortRate ?? 6.5, mortStart || "2020-01", mortTerm || 30, mortExtra || 0);
    mortByYear = mortgageAnnualPayments(ms);
  }

  // Guyton-Klinger helper (mirrors the App.jsx implementation).
  // incomeOffset/fixedCosts let the tracked ratio be the same net portfolio
  // need the baseline initWR was calibrated against (SS/annuity/otherIncome
  // net out of gross spend `w`; housing/carveouts add on top) — otherwise a
  // retiree whose SS starts at retirement has cur = gross-w/port far above an
  // initWR calibrated net-of-SS, triggering a bogus capital-preservation cut
  // every year regardless of how healthy the portfolio actually is.
  function gkWithdraw(port, initWR, lastW, lastRet, inflRate, floor, ceiling, incomeOffset = 0, fixedCosts = 0) {
    if (!port || port <= 0) return floor || 0;
    // Cap the CPI pass-through per the original GK paper (App.jsx's
    // guytonKlingerWithdrawal applies the same GK_INFLATION_CAP = 0.06) — only
    // the inflation step is capped, not the whole withdrawal formula.
    const cappedInfl = Math.min(GK_INFLATION_CAP, inflRate);
    let w = lastRet >= 0 ? lastW * (1 + cappedInfl) : lastW;
    // Guard: if the baseline draw is already fully covered by income at
    // retirement (initWR <= 0), skip the band adjustments entirely — otherwise
    // cur <= 0.8*0 is always true and fires a meaningless +10% raise every year.
    if (initWR > 0) {
      const netNeed = Math.max(0, w - incomeOffset) + fixedCosts;
      const cur = port > 0 ? netNeed / port : 0;
      if (cur <= initWR * 0.8) w *= 1.1;
      else if (cur >= initWR * 1.2) w *= 0.9;
    }
    return Math.max(floor || 0, Math.min(ceiling || Infinity, w));
  }

  // Tax helpers.
  // ltcg = realized capital gain from this year's taxable-brokerage draw (0
  // for callers that don't pass it — e.g. a pure conversion-tax probe on an
  // already-computed gain reuses that same value rather than re-deriving it,
  // so the conversion delta stays a pure conversion cost).
  // magiLookback = MAGI from two years ago (IRMAA's 2-year lookback). When the
  // caller supplies it, the IRMAA charge uses that instead of this year's own
  // MAGI — the current year `yr` still selects the bracket table. `null`
  // (default) preserves same-year-MAGI behavior for callers without history
  // (e.g. the first two retirement years fall back to this — pre-retirement
  // wage income isn't modeled, so there's nothing real to look back on yet).
  function yearTax(age, yr, fromPretax, ssGross, annuityTaxable, rmd, inflFactor, otherTaxable = 0, ltcg = 0, magiLookback = null) {
    const iF  = inflFactor;
    const fB  = idxB(fedBaseAt(age), iF);
    // IRC §86 provisional-income tiers (0% / 50% / 85% of SS taxable). Realized
    // gains count toward provisional income (they're part of MAGI) even though
    // they aren't part of ordinary otherOrdInc/totInc below.
    const otherOrdInc = annuityTaxable + rmd + fromPretax + otherTaxable;
    const taxSS = Math.round(taxableSocialSecurity(ssGross, otherOrdInc + ltcg, mfjAt(age)));
    const totInc = taxSS + otherOrdInc; // ordinary income total (excludes LTCG)
    // IRMAA MAGI = AGI (incl. the full realized gain) + tax-exempt interest;
    // untaxed SS isn't added back. Computed here, ahead of the deductions,
    // because the OBBBA senior bonus's phase-out is MAGI-keyed, and a
    // deduction should never be able to net itself out of MAGI.
    const magi = totInc + ltcg;
    const sd  = stdDed(perPersonAgeAt(age), mfjAt(age), iF, spAgeAt(age));
    // OBBBA senior bonus (2025-2028 only, $0 from 2029) — separate, additive,
    // not inflation-indexed. Reduces taxable income only, never `magi` above.
    const seniorBonus = getSeniorBonusDeduction(perPersonAgeAt(age), mfjAt(age) ? "mfj" : "single", magi, yr, spAgeAt(age));
    const ded = sd + seniorBonus;
    const txInc  = Math.max(0, totInc - ded);
    // LTCG stacks on top of ordinary income — the deductions soak into
    // gains first if ordinary income didn't fully use them.
    const gainTxInc = Math.max(0, totInc + ltcg - ded) - txInc;
    const fedOrdinary = progTax(txInc, fB);

    // LTCG bracket walk over the stacked interval [txInc, txInc + gainTxInc).
    const ltcgBr = idxB(mfjAt(age) ? LTCG_BRACKETS_2026_MFJ : LTCG_BRACKETS_2026_SINGLE, iF);
    const ltcgTax = Math.round(progTax(txInc + gainTxInc, ltcgBr) - progTax(txInc, ltcgBr));

    // NIIT (IRC §1411): 3.8% of the lesser of net investment income (LTCG here)
    // or the excess of MAGI over the statutory (not inflation-indexed) threshold.
    const niitThreshold = mfjAt(age) ? NIIT_THRESHOLD_MFJ : NIIT_THRESHOLD_SINGLE;
    const niit = ltcg > 0 ? Math.round(NIIT_RATE * Math.min(ltcg, Math.max(0, magi - niitThreshold))) : 0;

    // LTCG tax + NIIT fold into fedT so the funding-identity math (irmaaFull =
    // fedT + stT + irmaa) keeps working unchanged; both are also returned
    // separately for UI surfacing.
    const fedT   = Math.round(fedOrdinary) + ltcgTax + niit;
    // States generally tax capital gains as ordinary income (no LTCG preferential
    // rate) — add the realized gain to the state taxable base.
    const stBr   = stateBrAt(age);
    // NJ fully exempts Social Security from state tax (CLAUDE.md rule 4) —
    // txInc already has taxSS folded into it via totInc, so back it out of
    // the state base specifically. Real per-state SS treatment varies; this
    // app only models NJ's exemption explicitly (the documented domicile),
    // so no other state gets this subtraction.
    const stateTaxSS = stateOfResidence === "NJ" ? taxSS : 0;
    const stT    = stBr ? Math.round(progTax(Math.max(0, txInc - stateTaxSS) + ltcg, idxB(stBr, iF))) : 0;
    // IRMAA 2-year lookback: the charge uses the 2-years-ago MAGI when
    // supplied, else this year's own MAGI (the pre-lookback fallback).
    // Because magiLookback is fixed before the tax↔draw fixed point runs (it
    // doesn't depend on this year's draws), `irmaa` is effectively constant
    // across passes for a given year — an improvement over the old same-year
    // charge, which was itself part of the step function the fixed point had
    // to converge through.
    const irmaaMagi = (typeof magiLookback === "number" && !isNaN(magiLookback)) ? magiLookback : magi;
    // Per-person Medicare start — see irmaaCost's `beneficiaries` param.
    const medicareHeads = personsAtLeastAge(perPersonAgeAt(age), spAgeAt(age), mfjAt(age), 65);
    const irmaa  = medicareHeads > 0
      ? irmaaCost(irmaaMagi, yr, infR, mfjAt(age), medicareHeads)
      : 0;
    let margR = 0;
    for (const b of fB) { if (txInc > b.lo) margR = b.rate; else break; }
    // `totalTax` here is fed+state only (irmaa is reported separately / folded
    // via irmaaFull) — the conversion-delta math further down already takes
    // `tax.totalTax - taxNoConv.totalTax`, so a same-year conversion's
    // incremental cost has never included IRMAA and needs no change for the
    // lookback: IRMAA can't move within a year regardless of convAmt now that
    // it's sourced from a fixed 2-years-ago MAGI.
    return { fedTax: fedT, stateTax: stT, irmaa, totalTax: fedT + stT, irmaaFull: fedT + stT + irmaa,
             effectiveRate: (totInc + ltcg) > 0 ? (fedT + stT) / (totInc + ltcg) : 0, marginalBracket: margR,
             // Exposed for the Tax Details modal's Federal Tax Bracket Analysis:
             // the EXACT inflation-indexed bracket array this year was taxed
             // with (fB), the deduction applied (ded = std + senior bonus), and
             // the federal ORDINARY tax progTax(txInc, fB) returns. The modal
             // walks fB over txInc to show per-bracket fill — its per-bracket
             // sum equals fedOrdinary by construction (same array, same
             // progTax formula), never an independent recompute (Rule 8).
             fedBrackets: fB, deduction: Math.round(ded), fedOrdinary: Math.round(fedOrdinary),
             taxableIncome: txInc, totInc, taxSS, ltcgTax, niit, realizedGain: Math.round(ltcg),
             // This year's own MAGI (never the lookback substitution) —
             // runScenario stores this per age so it becomes magiLookback two
             // years from now.
             magi };
  }

  // The user's chosen account draw order (used by the "smart" = your-plan scenario).
  // The "naive" comparison scenario always drains pre-tax first, uncapped.
  const smartDrawOrder = resolveDrawOrder(orderingMode, withdrawalOrder);

  // ── Scenario runner ────────────────────────────────────────────────────────
  function runScenario(isSmart, acaSchedule = null) {
    let pretax = pretax0, roth = roth0, taxable = taxable0, cash = cash0;
    // Smart and naive each track their own basis (they draw taxable
    // differently year to year), both seeded from the same taxableBasis0.
    let taxableBasis = taxableBasis0;
    const rows = [];
    // IRMAA 2-year lookback history for this scenario (smart/naive diverge in
    // draws and conversions, so each gets its own MAGI-by-age history). Keyed
    // by age, populated with each year's final (post-conversion) MAGI at the
    // bottom of the loop below.
    const magiByAge = new Map();
    // Post-retirement per-year growth mirrors runMC's portReturn glidepath:
    // preGr below the switch age, postGr from it on. The switch age is
    // `glidepathSwitchAge`, defaulting to the retirement age, so by default
    // every year in this loop is at/after the switch and uses postGr, exactly
    // as before. Setting the field later than retirement (e.g. "90/10 until
    // 67, retire at 62") is what makes the preGr branch reachable here.
    // baseSp is entered in today's dollars; retirement starts in retirement-year dollars.
    const iF0  = Math.pow(1 + infR, retireYear - BASE_YEAR);
    const spAtRetire = baseSp * iF0;
    let sp = spAtRetire, lastRet = postGr;
    const totalPort0 = pretax + roth + taxable + cash;
    // Baseline initWR = net portfolio need at retirement / portfolio — the
    // same quantity (income-offset gross spend, plus housing/carveouts) the
    // yearly loop's `netNeed` computes, evaluated at the retirement year. ab0
    // includes propIncome to match this engine's own `annuity` term below
    // (Step 1) — otherwise the baseline and the tracked ratio would drift
    // apart even within this one engine.
    const ss0  = computeHouseholdSS(params, retireAge);
    // Same basis as the yearly `annuity` term: ab + propIncome summed, grown
    // at abGrowth. At the retirement year the growth factor is exactly 1.0
    // (age === retireAge), so no factor is applied here. propIncome is no
    // longer inflated by iF0 separately — that separate CPI track was half of
    // an old rental-income bug (see the Step 1 comment below for the rest).
    const ab0  = (ab > 0 ? ab : 0) + (propIncome || 0);
    const { total: otherInc0 } = computeOtherIncome(otherIncomes, retireYear, params);
    let housing0 = 0;
    if (housingType === "own") {
      housing0 = mortByYear.get(retireYear) || 0;
    } else if (housingType === "rent") {
      housing0 = Math.round((annualRent || 0) * iF0);
    }
    const carveout0 = carveouts.reduce((sum, c) => {
      return sum + (retireYear <= (c.endYear || 9999) ? Math.round((c.annual || 0) * iF0) : 0);
    }, 0);
    const initNeed0 = Math.max(0, spAtRetire - ss0 - ab0 - otherInc0) + housing0 + carveout0;
    const initWR = totalPort0 > 0 ? initNeed0 / totalPort0 : 0.04;
    let cTax = 0;

    // When the primary dies first and a younger spouse survives, the money
    // still has to last until the survivor reaches endAge, so the projection
    // runs past the age the primary would have reached, by the age gap.
    // Identical to endAge whenever no death is modeled or the primary is the
    // survivor.
    for (let age = retireAge; age <= planEnd; age++) {
      const yr  = retireYear + (age - retireAge);
      const iF  = Math.pow(1 + infR, yr - BASE_YEAR);
      const taxF = Math.pow(1 + infR, Math.max(0, yr - TAX_BASE_YEAR));
      const adjFloor   = Math.round(gkFloor   * iF);
      const adjCeiling = Math.round(gkCeiling * iF);
      // Per-year growth rate — mirrors runMC's portReturn glidepath switch
      // (preRetireEq below glideSwitchAge, postRetireEq from it on), not a flat
      // post-retirement rate, so this engine tracks runMC's glide path exactly.
      const gr = age < glideSwitchAge ? preGr : postGr;

      // IRMAA 2-year lookback: this year's charge is based on MAGI from
      // age-2, already stored in magiByAge from that year's own iteration.
      // Pre-retirement wage income isn't modeled (this engine only knows
      // portfolio/SS/rental/conversion income), so ages whose lookback would
      // reach into working years (age-2 < retireAge) fall back to null —
      // yearTax then uses same-year MAGI, matching the pre-lookback
      // approximation for exactly the first two retirement years.
      const twoYrAge = age - 2;
      const magiLookback = (twoYrAge >= retireAge && magiByAge.has(twoYrAge))
        ? magiByAge.get(twoYrAge)
        : null;

      // Step 1: Fixed income (computed before the spend adjustment so GK's
      // netNeed offset can use this year's own income/fixed-cost figures).
      const ss = computeHouseholdSS(params, age);
      // Rental / Airbnb income — has to match runMC and
      // simulateDeterministicWithStrategy exactly. This used to be a third,
      // divergent model: it hardcoded 1.03 growth (ignoring the user's
      // abGrowth), stopped all rental income at age 80, and inflated
      // propIncome at CPI on a separate track from ab. Now: sum the two
      // streams first, then grow the combined total once at the user's
      // abGrowth, capped at 20 years of compounding (the same cap both other
      // engines already apply).
      //
      // The age-80 stop is gone on purpose — it had no basis in anything the
      // user set, contradicted their own abEndYear input, and silently
      // understated rental income (and so overstated pretax/Roth draws and
      // tax) for every profile planning past 80.
      //
      // abReliability isn't applied here on purpose: it's a per-year
      // all-or-nothing coin flip that only means anything across runMC's many
      // paths (App.jsx: `rand() < abReliability/100`). Applying it as an
      // expected-value haircut in a single deterministic path would invent a
      // fourth model. simulateDeterministicWithStrategy likewise shows full
      // planned rental.
      // `??`, not `||`: abGrowth 0 means "this income never grows", and the
      // old `abGrowth || 3` silently grew it at 3%/yr anyway. The destructure
      // above still supplies 3.0 when the field is absent.
      const abGrowthFactor = Math.pow(1 + (abGrowth ?? 3) / 100, Math.min(Math.max(0, age - retireAge), 20));
      // Falsy abEndYear (0, null, undefined) means "no cutoff" — must match
      // App.jsx's `p.abEndYear && calYear > p.abEndYear` gate (runMC's
      // rentalForGK/effectiveAb and simulateDeterministicWithStrategy's `ab`)
      // exactly. This used to read `abEndYear == null || yr <= abEndYear`,
      // which treats 0 (the field's own unset default — see App.jsx's
      // `abEndYear: assumptions.abEndYear ?? null`, which passes 0 through
      // unchanged) as "ended in year zero," silently zeroing rental/annuity
      // income for every profile that never touched the field. The Waterfall
      // tab and PrintReport both read this row, so the bug was fully visible
      // to users — not just an internal drift between engines.
      const annuity = (abEndYear && yr > abEndYear)
        ? 0
        : Math.round(((ab > 0 ? ab : 0) + (propIncome || 0)) * abGrowthFactor);
      const fixedIncome = ss + annuity;

      // Other income streams (pensions, part-time work, etc.) — offset "need"
      // and, if taxable, stack as ordinary income alongside RMDs/pretax draws.
      let { total: otherIncTotal, totalTaxable: otherIncTaxable } = computeOtherIncome(otherIncomes, yr, params);

      // Housing cost: mortgage cash cost (P&I + extra, incl. the partial payoff
      // year) while the loan is active, or inflation-adjusted rent — same model
      // as runMC's `housingCost`.
      let housingCost = 0;
      if (housingType === "own") {
        housingCost = mortByYear.get(yr) || 0;
      } else if (housingType === "rent") {
        housingCost = Math.round((annualRent || 0) * iF);
      }

      // Other fixed expenses (HOA, insurance, college, etc.) active this year.
      // Planned one-off / periodic expenses — additive on top of the base spend
      // so the guardrails keep governing the recurring plan. See
      // computeCashFlowEvents.
      const ev = computeCashFlowEvents(cashFlowEvents, yr, inf, BASE_YEAR);
      // Advisory only — not charged to this year's draw, on purpose.
      //
      // This is a probability-weighted expectation (hcProb x mean cost), and
      // this engine produces a median path that a real person enacts:
      // "withdraw this much from this account this year." Charging E[X] into
      // a median path doesn't make sense — at the default 3.5%/yr the median
      // shock is $0, not $3,500. Charging it produced a draw that was wrong
      // in basically every actual year: a retiree either has no shock, or has
      // a ~$100k hip replacement.
      //
      // It also silently contaminated the GK guardrails below, which read it
      // as a fixed cost and lowered recommended spending against an expense
      // nobody pays.
      //
      // Real shock risk is modeled where it belongs: runMC draws it
      // stochastically (healthcareShockDraw), so the success rate still
      // prices it. This value is only emitted on the row so the UI can show
      // the risk beside the plan.
      const hcRisk = expectedHealthcareShock(age, { hcShockAge, hcProb, hcMin, hcMax }, iF);

      // Inflows (lump-sum pension, cash-balance rollover, inheritance, home
      // sale) get deposited into their destination bucket before this year's
      // draws, so the money is available now and compounds from here. Netting
      // them against spending instead would throw away everything beyond one
      // year's need — see computeCashFlowEvents.
      if (ev.inflow > 0) {
        pretax  += ev.byBucket.pretax  || 0;
        roth    += ev.byBucket.roth    || 0;
        cash    += ev.byBucket.cash    || 0;
        const taxableIn = ev.byBucket.taxable || 0;
        taxable += taxableIn;
        // Already-taxed money arrives as basis; only later growth is gain.
        // (An inherited brokerage account gets a stepped-up basis, so the same
        // rule holds there.)
        taxableBasis += taxableIn;
        // A taxable inflow is ordinary income in the year received, so it has
        // to reach the tax calc — but not otherIncTotal, which offsets
        // spending. Offsetting is what would discard the surplus; this money
        // was already deposited above.
        otherIncTaxable += ev.inflowTaxable;
      }

      // Annual yield tax drag (see taxableYield.js) — computed once against
      // the entering balance (already includes this year's inflow above,
      // untouched by anything below until the growth line). Real interest/
      // dividends are taxed the year they're paid whether or not they're
      // reinvested, so ordinaryYield stacks into this year's tax calc the
      // same way a taxable cash-flow inflow does, and qualifiedYield stacks
      // onto realized capital gains at each yearTax() call below.
      // qualifiedYield gets credited to taxableBasis after the draws/tax
      // resolve (with rmdExcess/surplusToTaxable below) — not here, and not
      // by touching the growth line — since it's already-taxed money that
      // must never be taxed again on a later withdrawal.
      const { yieldAmount: taxableYieldAmt, ordinaryYield: taxableOrdYield, qualifiedYield: taxableQualYield } =
        taxableYieldSplit(taxable, taxableYieldPct, taxableYieldOrdinaryPct);
      otherIncTaxable += taxableOrdYield;

      const carveoutCost = carveouts.reduce((sum, c) => {
        return sum + (yr <= (c.endYear || 9999) ? Math.round((c.annual || 0) * iF) : 0);
      }, 0);

      // Spend adjustment (every year after the first), unless a detailed
      // year-by-year budget was uploaded — that schedule is the plan.
      // Smart Waterfall hybrid (mirrors runMC's "smart" strategy):
      //   yearsRemaining > 15  → GK guardrails (adaptive, paper-faithful)
      //   yearsRemaining ≤ 15  → Bengen (inflation-only, no portfolio reaction)
      // The split point matches GK's own longevity-clause threshold, so we exit
      // GK exactly where its capital-preservation brake would be disabled.
      const totalPort = pretax + roth + taxable + cash;
      if (spSchedule && spSchedule.length) {
        sp = scheduleSpendForYear(spSchedule, yr, inf);
      } else if (age > retireAge && totalPort > 0) {
        const yrsRemaining = endAge - age;
        if (yrsRemaining > 15) {
          // Reference re-based on this year's income — a scheduled pension
          // raise shouldn't read as portfolio outperformance. See gkReferenceWR.
          const refWR = gkReferenceWR({
            plannedSpend: spAtRetire,
            cumInfl: Math.pow(1 + infR, age - retireAge),
            incomeOffset: fixedIncome + otherIncTotal,
            fixedCosts: housingCost + carveoutCost + ev.committed,
            portAtRetire: totalPort0,
          });
          // A plan with no planned spending has no floor to defend: passing
          // adjFloor here made a $0-spend plan draw the whole gkFloor every
          // year from age retireAge+1 (48k in the default profile).
          sp = gkWithdraw(
            totalPort, refWR, sp, lastRet, infR, baseSp > 0 ? adjFloor : 0, adjCeiling,
            fixedIncome + otherIncTotal, housingCost + carveoutCost + ev.committed
          );
        } else {
          sp = sp * (1 + infR);
        }
      }

      // Step 2: RMD (forced).
      let rmd = 0;
      if (age >= rmdAgeAt(age) && pretax > 0) {
        // Table II (Joint & Last Survivor) needs the spouse's age and applies
        // only while a spouse MORE than 10 years younger is alive and the
        // return is filed jointly — misapplying it to a spouse 5 years younger,
        // or to a stale useJointRmdTable=true after switching to "single", is
        // what jointRmdDivisor/filesJointlyAt guard against. The old one-age
        // joint map also stopped at 90, and `tbl[age] || 15.0` then used 15.0
        // at 91+ (Uniform is 8.9 at 95 — an RMD about 40% too small). Any
        // null from the joint lookup now falls through to the Uniform table,
        // which covers every modeled age.
        const jointDivisor = (useJointRmdTable && mfjAt(age))
          ? jointRmdDivisor(age, spouseAgeAt(params, age))
          : null;
        const divisor = jointDivisor ?? RMD_DIV[age] ?? 15.0;
        rmd = Math.round(pretax / divisor);
        pretax -= rmd;
      }

      // Steps 3-6: Portfolio draws + tax funding (fixed-point).
      // "Need" reflects the year's full cash requirement: base spending plus
      // housing/carveout obligations, net of fixed and other income, plus the
      // taxes the draw itself creates (fed + state + IRMAA). Taxes depend on
      // fromPretax, which depends on the draw size, which depends on taxes,
      // so we iterate to convergence. RMD proceeds fund the need first; any
      // excess RMD is reinvested in the taxable bucket below.
      // Blanchett spending smile — a real lifestyle curve applied to this
      // year's spend. Not fed back into `sp` on purpose, since that's the
      // withdrawal strategy's running state: multiplying that would compound
      // the smile year over year and corrupt GK's own inflation logic. This is
      // an overlay on what the strategy decided, not a change to the strategy.
      const smileFactor = spendingSmileFactor(age, retireAge, smile !== false);
      const spSmiled = sp * smileFactor;
      // hcRisk isn't in this sum — see its declaration above. Every term here
      // is a cash obligation the user actually pays this year.
      //
      // Income nets against the TOTAL outlay, not just core spending. Floored
      // per term (the old `Math.max(0, sp - income) + housing + carveouts`)
      // let income that covered core spending still draw housing and
      // carveouts in full: a household with $92k of Social Security and
      // pension and $70k of outlay had $30k/yr drawn from savings and spent on
      // nothing, and the Income chart showed a draw with no expense behind it.
      // Floored once, at the end, the same income pays whatever the outlay is,
      // and `incomeSurplus` below picks up only what is genuinely left over —
      // the two can no longer both be positive, so nothing is counted twice.
      const baseNeed = Math.max(0, spSmiled + housingCost + carveoutCost + ev.total - fixedIncome - otherIncTotal);

      // ACA premium for this year, priced on the FIRST pass's MAGI and charged
      // here as a fixed cost. Pass 1 carries no schedule, so it charges nothing
      // and only reports the MAGI the schedule is built from.
      const acaCharged = acaSchedule ? (acaSchedule.get(yr) || 0) : 0;

      // Income surplus.
      // The `Math.max(0, …)` above discards every dollar of income beyond
      // spending, but the tax on that income was still charged to the
      // portfolio. So money the household actually received evaporated, and
      // the portfolio paid its bill. A household with $400k of rental income
      // and $60k of spending discarded $340k/yr, drew ~$100k/yr from the
      // 401(k) to pay tax on income it had received, and depleted: Monte
      // Carlo scored it under 50%.
      //
      // Same family of bug as an earlier inheritance case — netting an inflow
      // against one year of spending throws away the rest. The fix there was
      // to deposit the surplus; same fix here.
      //
      // Applied in two steps below: the surplus funds this year's tax bill
      // first (you pay tax out of the income you received, not by selling
      // assets), and anything still left is deposited into the taxable bucket
      // as basis, because it's after-tax money that should compound.
      const incomeSurplus = Math.max(0, (fixedIncome + otherIncTotal) - (spSmiled + housingCost + carveoutCost + ev.total));

      // Steps 3-5: portfolio draws. The draw order differs by scenario:
      //   • smart — cash → taxable → pretax (bracket-capped) → Roth (tax-optimal)
      //   • naive — pretax (uncapped) → cash → taxable → Roth ("pretax first":
      //     the no-planning retiree drains the 401k/IRA first, maximizing ordinary
      //     income early; Roth is still saved for last)
      let fromCash = 0, fromTaxable = 0, fromPretax = 0, fromRoth = 0;
      let pretaxCapReason = "uncapped";
      let rothReserveHeld = 0;
      // True when the emergency reserve had to be broken to stay funded — a
      // real event the user needs to be able to see, not an internal detail.
      let rothReserveBroken = false;
      let taxNoConv = null;
      let taxDue = 0;
      let earlyPenalty = { penalty: 0, exemptAmount: 0, reason: "" };

      // Snapshot each bucket's balance right here — after RMD forcing
      // (pretax already had `rmd` subtracted above) and after this year's
      // cashFlowEvents deposit into cash, but before any discretionary draw.
      // Nothing below the pass loop mutates cash/taxable/pretax/roth until
      // the final assignment (~line 1499), so these stay valid through every
      // pass. Emitted on the row so a UI tooltip can show "how did we get to
      // $X End" term-by-term without re-deriving the engine's own numbers
      // (CLAUDE.md rule 8 — one engine value, one reader).
      const cashStart = cash, taxableStart = taxable, pretaxStart = pretax, rothStart = roth;

      // 12 passes, not 4: the tax↔draw fixed point converges geometrically at
      // roughly the marginal rate (~0.3x/pass), so 4 passes systematically
      // came up $100-350 short of the true tax bill every year — a persistent
      // underfunding of the draws the user acts on. The <$1 break below makes
      // extra passes free once converged (typically pass 5-7).
      for (let pass = 0; pass < 12; pass++) {
        // Surplus income funds the tax bill before any asset is sold (§34).
        let need = Math.max(0, baseNeed + acaCharged + taxDue - rmd - incomeSurplus);
        fromCash = 0; fromTaxable = 0; fromPretax = 0; fromRoth = 0;
        pretaxCapReason = "uncapped";

        const drawCash    = () => { fromCash    = Math.min(need, cash);    need -= fromCash;    };
        const drawTaxable = () => { fromTaxable = Math.min(need, taxable); need -= fromTaxable; };

        // Step 5 — Pretax (bracket-capped in smart mode, uncapped in naive).
        //
        // Known limits of both guards: the bracket cap and the IRMAA guard
        // each optimize one year at a time against ordinary income only, and
        // that creates two blind spots at the lifetime scale.
        //
        // First, RMD compounding. Every dollar the guard keeps in pretax this
        // year compounds and enlarges next decade's RMD, which is forced
        // income neither guard can cap. Under our current expected-return
        // assumptions that compounding is fast enough that a tighter yearly
        // cap can actually raise lifetime IRMAA — the guard produced a
        // smaller MAGI today but a larger RMD later, and the RMD alone
        // breaches a tier.
        //
        // Second, LTCG blindness. IRMAA is charged on true MAGI, which
        // includes LTCG from taxable draws. The guard sizes pretax against
        // tier-1 using SS+RMD+annuity+pretax only — LTCG isn't in that room
        // calc. So a year can flag pretaxCapReason = "irmaa_ceil" and still
        // incur an IRMAA charge, because LTCG pushed real MAGI past a tier
        // the guard never saw.
        //
        // What we can actually prove: in years the IRMAA guard binds, it
        // holds the pretax draw at or below the same year without the guard.
        // Whether that translates into less IRMAA depends on RMD trajectory
        // and LTCG realization, both outside the guard's field of view. See
        // irmaaGuardIndependent.test.js "shrinks the pretax draw".
        //
        // Fixing either blind spot would need a look-ahead / DP solver that
        // trades today's marginal cost against expected future RMD and LTCG.
        // That's out of scope for a per-year waterfall.
        const drawPretax = () => {
          let pretaxAllowed = need;
          // Either constraint can bind independently. The IRMAA guard used to
          // be nested inside this bracket-target check, so ticking "protect
          // me from IRMAA" did nothing at all whenever the bracket target was
          // "off" — a ghost setting, verified byte-identical with the guard
          // on and off. Anyone who wanted IRMAA protection without bracket
          // optimization got none. Safe to decouple now that the
          // essential-spending override below stops either cap from starving
          // a solvent household.
          const bracketSet = !!(withdrawalBracketTarget && withdrawalBracketTarget !== "off");
          const irmaaOn    = !!irmaaGuard && age >= 63;
          if (isSmart && (bracketSet || irmaaOn)) {
            const sd      = stdDed(perPersonAgeAt(age), mfjAt(age), taxF, spAgeAt(age));
            // 85% SS inclusion here is a deliberate worst-case estimate: the pretax draw
            // being sized below itself raises provisional income, so assuming max inclusion
            // keeps the bracket cap conservative (never overshoots the target ceiling).
            const ordFloor = Math.round(ss * 0.85) + rmd + annuity + otherIncTaxable;
            // Infinity when only the IRMAA guard is active: the min() below
            // then makes the IRMAA tier the sole binding ceiling.
            let ceiling = bracketSet ? bracketCeiling(withdrawalBracketTarget, mfjAt(age), taxF) : Infinity;
            const irmaaTier1 = mfjAt(age) ? IRMAA_TIER1_2026_MFJ : IRMAA_TIER1_2026_SINGLE;
            // The OBBBA senior bonus shelters ordinary income exactly as the
            // standard deduction does, so it belongs in this room calc too.
            // Its phase-out is MAGI-keyed, and MAGI rises with the very draw
            // being sized, so we estimate the bonus at the high end of
            // plausible MAGI (floor + the room before the bonus) — worst-case
            // phase-out, smallest bonus. Same conservative direction as the
            // 85% SS inclusion above: this may under-fill the bracket but can
            // never overshoot it. The bonus estimate needs a finite ceiling;
            // with no bracket target the IRMAA tier is the only thing that
            // can bind, so we use it as the proxy.
            const ceilingForBonus = Number.isFinite(ceiling)
              ? ceiling
              : Math.max(0, Math.round(irmaaTier1 * taxF) - sd);
            // NOT Math.max(0, ordFloor - sd)/Math.max(0, ordFloor - ded) — a
            // deduction unused by other-ordinary-income (the "Golden Window":
            // early retirement, no SS/RMD/rental yet, ordFloor can be $0)
            // still has to carry into the room this draw gets, or the
            // bracket-fill target under-fills by up to the whole standard
            // deduction (~$32-35K MFJ). Only the OUTER room clamp (room =
            // Math.max(0, ceiling - taxSoFar), below) needs a floor at 0 —
            // taxableIncome itself is what can never go negative, not this
            // intermediate. Regression found by a from-scratch engine audit;
            // Step 6.5's conversion-room formula (a few lines down this same
            // file) already gets this right — this now matches it.
            const roomPreBonus = Math.max(0, ceilingForBonus - (ordFloor - sd));
            const ded = sd + getSeniorBonusDeduction(
              perPersonAgeAt(age), mfjAt(age) ? "mfj" : "single", ordFloor + roomPreBonus, yr, spAgeAt(age)
            );
            const taxSoFar = ordFloor - ded;

            // `irmaaTier1` is a MAGI threshold but `bracketCeiling("irmaa")` returns it
            // as a taxable-income ceiling, so the target alone binds too — guard or not.
            if (irmaaOn || withdrawalBracketTarget === "irmaa") {
              // `ded` is subtracted here only to move the IRMAA MAGI threshold
              // into the same taxable-income space as `ceiling`/`taxSoFar`. It
              // cancels out of `room = ceiling - taxSoFar` algebraically, so
              // this does not reduce true MAGI. It has to be the same `ded`
              // used for taxSoFar above for that cancellation to hold — don't
              // "fix" one without the other.
              const irmaaCap = Math.round(irmaaTier1 * taxF) - ded;
              if (irmaaCap < ceiling) {
                ceiling = irmaaCap;
                pretaxCapReason = "irmaa_ceil";
              }
            }

            if (Number.isFinite(ceiling)) {
              const room = Math.max(0, ceiling - taxSoFar);
              pretaxAllowed = Math.min(need, room);
              if (pretaxCapReason !== "irmaa_ceil") {
                pretaxCapReason = pretaxAllowed < need
                  ? `bracket_${withdrawalBracketTarget}`
                  : "uncapped";
              }
            }
          }

          fromPretax = Math.min(pretaxAllowed, pretax);
          if (pretax <= pretaxAllowed) pretaxCapReason = "exhausted";
          need -= fromPretax;
        };

        // Step 6 — Roth. Reserve floor respected in the smart (your-plan) scenario,
        // wherever Roth sits in the order. Naive keeps zero floor.
        const drawRoth = () => {
          const rothFloor = isSmart ? (rothEmergencyReserve || 0) : 0;
          const rothAvail = Math.max(0, roth - rothFloor);
          fromRoth = Math.min(need, rothAvail);
          rothReserveHeld = Math.max(0, roth - rothFloor - fromRoth);
          need -= fromRoth;
        };

        // Drain buckets in order. The smart (your-plan) scenario uses the user's
        // chosen order; the naive comparison always drains pre-tax first, uncapped.
        // Ordering is orthogonal to the guardrails: drawPretax caps itself and
        // drawRoth holds its reserve wherever each falls in the sequence.
        const drawFns  = { cash: drawCash, taxable: drawTaxable, pretax: drawPretax, roth: drawRoth };
        const drawSeq  = isSmart ? smartDrawOrder : NAIVE_DRAW_ORDER;
        for (const bucket of drawSeq) drawFns[bucket]();

        // Essential-spending override — the bracket cap is soft.
        // The bracket target chooses which dollars to draw. It should never
        // decide whether the household eats. If every bucket has run and
        // `need` is still unfunded while pre-tax money remains, the cap
        // yields: paying a higher marginal rate is strictly better than an
        // unfunded year, and a real retiree in that position just takes the
        // larger distribution.
        //
        // Without this, a household whose non-portfolio income (rental,
        // pension, annuity) fills the target bracket by itself had zero
        // room, so a portfolio that's mostly pre-tax couldn't be drawn at
        // all — and the path was scored as failed while holding millions.
        // Reported case: $1.75M in a 401(k), $20k Roth, $40k HSA, $93k rental
        // growing 3%/yr, 22% target, single filer, showing 3.3% success where
        // the true figure is ~100%. The `alive` curve gave it away: 59% alive
        // at 66 with a $3.98M median.
        //
        // Not touching the Roth emergency reserve here on purpose. That's a
        // separate, explicit user instruction with its own semantics;
        // widening this fix to override it too would change behavior nobody
        // asked for.
        if (need > 0.01 && pretax > fromPretax) {
          const extra = Math.min(need, pretax - fromPretax);
          fromPretax += extra;
          need -= extra;
          // Surfaced, not silent: the user gave up a tax preference to stay
          // funded, and that's exactly the tradeoff they should see.
          pretaxCapReason = "bracket_exceeded_to_fund_spending";
        }

        // Roth emergency reserve is a reserve, not a vault.
        // Same kind of bug as the override above: an explicit
        // `rothEmergencyReserve` was a hard wall, so a household could be
        // scored as failed with the reserve sitting untouched. Measured:
        // reserve $0 gave 100% success; reserve $1.9M against a $2.05M
        // portfolio gave 47%, with no other change.
        //
        // The reserve had been left out of the override above on the grounds
        // that it's an explicit user instruction. That reasoning was wrong: a
        // field named "emergency reserve" needs to be reachable in an
        // emergency, and running out of money is the emergency. Holding it
        // back to the point of failing the plan protects the money from its
        // own purpose.
        //
        // Strictly last: every other bucket, including uncapped pre-tax, has
        // to be exhausted first, so a plan with any other option still leaves
        // the reserve alone. That keeps the intent while removing the false
        // failure.
        if (need > 0.01 && isSmart && (rothEmergencyReserve || 0) > 0) {
          const reserveLeft = Math.max(0, roth - fromRoth);
          if (reserveLeft > 0) {
            const extra = Math.min(need, reserveLeft);
            fromRoth += extra;
            need -= extra;
            rothReserveHeld = Math.max(0, roth - fromRoth);
            rothReserveBroken = true;
          }
        }

        // Realized LTCG on this pass's taxable draw — read-only off the
        // current (pre-draw) taxable balance/basis; the real `taxableBasis`
        // is mutated exactly once below, after the fixed point converges.
        const gPass = realizedGainFor(fromTaxable, taxable, taxableBasis);
        // Source-aware tax on this pass's draws; converge on the funded
        // amount. magiLookback makes the IRMAA component a per-year constant
        // across passes (it depends on the already-known age-2 MAGI, not this
        // pass's draws) — an improvement over the old same-year charge, which
        // was itself part of the step function the fixed point had to
        // converge through.
        taxNoConv = yearTax(age, yr, fromPretax, ss, annuity, rmd, taxF, otherIncTaxable, gPass + taxableQualYield, magiLookback);
        // IRC §72(t) 10% additional tax. Inside the fixed point because it's
        // a real cash cost that the draws themselves have to fund: a bigger
        // pretax draw owes a bigger penalty, which widens the need, which
        // grows the draw. Converges with the rest of the tax bill.
        //
        // Base is the pretax distribution (spending draw + RMD). A Roth
        // conversion isn't a distribution and gets added after the conversion
        // is sized, below — never here.
        earlyPenalty = earlyWithdrawalPenalty({
          separationQualifies: ruleOf55Ok,
          age, pretaxDistribution: fromPretax + rmd,
          ruleOf55, ruleOf55Share, retireAge,
          sepp72t, sepp72tStartAge: sepp72tStartAge ?? retireAge,
        });
        const newTax = taxNoConv.irmaaFull + earlyPenalty.penalty; // all real cash costs
        if (Math.abs(newTax - taxDue) < 1) { taxDue = newTax; break; }
        taxDue = newTax;
      }

      // Realized gain for the year (final, converged fromTaxable) — the single
      // authoritative value used both to mutate taxableBasis below and to feed
      // the Roth-conversion delta-tax calls, so the delta stays a pure
      // conversion cost rather than mixing in a different gain estimate.
      const realizedGain = realizedGainFor(fromTaxable, taxable, taxableBasis);

      // Step 6.5: Roth conversion (smart scenario only).
      // A pinned conversionOverrides amount wins; otherwise fill remaining room
      // to rothConversionTarget's bracket ceiling, sized off the taxable income
      // from the spending draw alone (mirrors runMC's bracket-fill behavior).
      let convAmt = 0;
      // Why the conversion was limited: "bracket" | "irmaa_ceil" | "manual" | null.
      // Kept as a named reason (mirroring pretaxCapReason) so a future
      // conversionRoomAllCliffs() can extend the min(...) below with ACA / LTCG /
      // NIIT rooms and report which cliff actually bound, without a rewrite.
      let convCapReason = null;
      // The MAGI ceiling the IRMAA cap implies, in the year's own dollars. Kept
      // apart from `ceilingConv` because the conversion→MAGI map is not linear:
      // a conversion raises taxable Social Security, so room measured against
      // pre-conversion income overshoots the cap it was sized to.
      let irmaaCapMagi = null;
      // The two numbers a user needs to check the conversion themselves, in
      // the same year's dollars the row is stated in. This is reported
      // because a user did exactly this arithmetic and reached the wrong
      // conclusion: they compared the row's gross ordinary income against the
      // 2026 nominal bracket top from an IRS table, and concluded the plan
      // had blown through 22% into 24%. It hadn't — the deduction comes off
      // first, and the ceiling is indexed forward — but nothing on screen
      // carried either number, so the check they could actually run was
      // guaranteed to mislead them.
      //
      // `bracketTopYr` is the effective ceiling after the IRMAA cap, not the
      // raw bracket top, so it always agrees with convCapReason.
      let bracketTopYr = null, stdDedYr = null;
      if (isSmart) {
        const pretaxAfterDraw = Math.max(0, pretax - fromPretax);
        const override = overrideMap.get(yr);
        if (override != null) {
          convAmt = Math.min(Math.max(0, override), pretaxAfterDraw);
          convCapReason = "manual";
        } else if (rothConversionTarget && rothConversionTarget !== "off" && pretaxAfterDraw > 1000) {
          const sdConv = stdDed(perPersonAgeAt(age), mfjAt(age), taxF, spAgeAt(age));
          let ceilingConv = bracketCeiling(rothConversionTarget, mfjAt(age), taxF);
          convCapReason = "bracket";
          // OBBBA senior bonus, estimated at the high end of plausible MAGI
          // (pre-conversion MAGI + the room before the bonus) so the phase-out is
          // worst-cased and the conversion can't be over-sized.
          const roomPreBonus = Math.max(0, ceilingConv + sdConv - taxNoConv.totInc);
          const dedConv = sdConv + getSeniorBonusDeduction(
            perPersonAgeAt(age), mfjAt(age) ? "mfj" : "single", taxNoConv.magi + roomPreBonus, yr, spAgeAt(age)
          );
          // The IRMAA guard used to cap only the Step-5 pretax draw, so a
          // conversion sized to the income-tax bracket ceiling could still push
          // MAGI across an IRMAA tier — the exact thing the guard is sold as
          // preventing. This mirrors Step 5's cap here.
          //
          // A few things worth knowing before touching this:
          //  1. `dedConv` is subtracted only to express the MAGI threshold in the
          //     same space as `ceilingConv`; it cancels out of `room` below, so
          //     this does not reduce true MAGI.
          //  2. `realizedGain` is subtracted because MAGI includes realized gains
          //     while `taxNoConv.totInc` (the base `room` is measured against)
          //     excludes them. Without it the room would be overstated by the
          //     year's gain and the conversion could still breach the tier.
          //     Step 5's own irmaaCap doesn't do this yet — that pre-existing
          //     LTCG-in-MAGI gap is documented in runMC and left unchanged here
          //     rather than silently widening this fix's scope.
          //  3. The `age >= 63` gate is the same as Step 5's on purpose, and it's
          //     correct for conversions too: IRMAA runs on a 2-year lookback, so
          //     a conversion at age >= 63 first bites at age >= 65 — exactly when
          //     Medicare premiums begin. Converting at 62 (lookback lands at 64,
          //     pre-Medicare) is correctly exempt.
          //  4. This caps against the current year's tier ceiling, though the MAGI
          //     it produces is actually charged in yr+2 (whose ceiling is higher,
          //     being inflation-indexed). That makes this cap slightly strict, not
          //     loose — it can only under-convert, never let a conversion slip past
          //     the real future cliff. That's the right failure direction for a
          //     guardrail; don't "fix" it into an off-by-2-years bug.
          // Picking "irmaa" as the target states the intent, so it binds there even
          // with the guard off or under the age gate.
          if (rothConversionTarget === "irmaa" || (irmaaGuard && age >= 63)) {
            const irmaaTier1 = mfjAt(age) ? IRMAA_TIER1_2026_MFJ : IRMAA_TIER1_2026_SINGLE;
            // Subtracts BOTH LTCG sources that feed MAGI but not taxNoConv.totInc:
            // realizedGain (from a taxable draw) and taxableQualYield (the
            // taxable-yield-drag feature's qualified-dividend/LTCG-rate slice,
            // added Sep 2026). Omitting the latter let a conversion sized here
            // push true MAGI past the IRMAA tier even with the guard on, once
            // taxableYieldPct > 0 — dormant at that field's default of 0.
            irmaaCapMagi = Math.round(irmaaTier1 * taxF);
            const irmaaCapConv = irmaaCapMagi - realizedGain - taxableQualYield - dedConv;
            if (irmaaCapConv < ceilingConv) {
              ceilingConv = irmaaCapConv;
              convCapReason = "irmaa_ceil";
            }
          }
          // Captured after the IRMAA cap above, so what's reported is the
          // ceiling that actually bound. `dedConv` (not the bare standard
          // deduction) is what `room` is measured against — it carries the OBBBA
          // senior bonus — so reporting `sdConv` here wouldn't reconcile.
          bracketTopYr = Number.isFinite(ceilingConv) ? Math.round(ceilingConv) : null;
          stdDedYr     = Math.round(dedConv);
          const room = Math.max(0, ceilingConv + dedConv - taxNoConv.totInc);
          if (room > 500) convAmt = Math.min(room, pretaxAfterDraw);
          else convCapReason = null;

          // When the IRMAA cap bound, re-size against the MAGI this year will
          // actually report instead of trusting `room`. `room` is measured from
          // pre-conversion income, but converting raises taxable Social Security
          // (up to $0.85 per $1), so the result sits above the ceiling it was
          // sized to — a clamp would cap the overshoot and still strand bracket
          // room. Monotone: a larger conversion never lowers MAGI, so bisect.
          if (irmaaCapMagi != null && convAmt > 0) {
            const magiAtConv = (c) => yearTax(
              age, yr, fromPretax + c, ss, annuity, rmd, taxF, otherIncTaxable,
              realizedGain + taxableQualYield, magiLookback,
            ).magi;
            // The cap bound and the reason this search terminates live in
            // engine/maxConversionUnderCap.js, so runMC can call the same one.
            convAmt = maxConversionUnderCap({
              magiAtConv, convAmt, capMagi: irmaaCapMagi,
            });
          }
        }
      }

      // Step 7: Tax calculation — conversion stacks as ordinary income.
      // The same `realizedGain` and same `magiLookback` are passed to both the
      // with-conversion and no-conversion yearTax calls — the LTCG tax cancels
      // out of the delta and convTax isolates the conversion's own cost. IRMAA
      // is sourced from the fixed age-2 MAGI, not this year's convAmt, so it's
      // identical in `tax` and `taxNoConv` regardless of conversion size — a
      // same-year conversion can't move its own year's IRMAA charge under the
      // lookback (convTax below already uses totalTax = fed+state only,
      // excluding irmaa, so this was already a pure conversion cost and needed
      // no change here).
      let tax     = convAmt > 0 ? yearTax(age, yr, fromPretax + convAmt, ss, annuity, rmd, taxF, otherIncTaxable, realizedGain + taxableQualYield, magiLookback) : taxNoConv;
      let convTax = convAmt > 0 ? Math.max(0, tax.totalTax - taxNoConv.totalTax) : 0;

      // Affordability: pretax has to cover both the conversion and its incremental tax.
      // Shrink (rather than zero out) when the full fill can't be afforded — converging
      // toward the largest conversion the remaining pretax balance can self-fund.
      // Who actually pays the conversion tax.
      //   "from_conversion" — withhold it out of the amount transferred, so less
      //                       lands in the Roth. Nothing else is touched.
      //   anything else     — pay it from real, tracked buckets: taxable first,
      //                       then cash, then pre-tax as the last resort.
      //
      // Before this, `taxFunding` was read by nothing in this engine (it only
      // existed in the dead buildRothExplorer path), so conversion tax always
      // came out of pre-tax no matter what the user chose — silently the most
      // punitive option, and the "outside cash" choice implied an unlimited
      // external pot the simulation never tracked or depleted. Both are gone
      // now: every dollar of conversion tax leaves a balance the user
      // actually entered, and the plan can run out of money paying it. If we
      // don't know about money, we don't spend it.
      // The Profile dropdown emits "from_conv" (App.jsx). "from_conversion" is
      // accepted too so a stored profile written with either spelling
      // behaves the same — a mismatch here fails silently: withholding never
      // fires and the tax quietly comes from the buckets instead, which is
      // exactly the class of bug this whole change is fixing.
      const withholdFromConversion = taxFunding === "from_conv" || taxFunding === "from_conversion";
      // Funds available to pay tax without touching pre-tax, after this year's
      // spending draws have already been taken.
      const taxableLeftForConv = Math.max(0, taxable - fromTaxable);
      const cashLeftForConv    = Math.max(0, cash    - fromCash);
      const outsideFundsForConv = withholdFromConversion
        ? 0
        : taxableLeftForConv + cashLeftForConv;

      if (convAmt > 0) {
        const convAmtBeforeShrink = convAmt;
        for (let i = 0; i < 5 && convAmt > 0; i++) {
          // Affordability now depends on where the tax comes from.
          //   withholding: the conversion pays for itself, so pre-tax only needs to
          //                cover the gross conversion.
          //   real buckets: taxable+cash absorb the tax first; only the excess falls
          //                back to pre-tax, so that's all pre-tax has to cover.
          const taxOnPretax = withholdFromConversion
            ? 0
            : Math.max(0, convTax - outsideFundsForConv);
          const needFromPretax = withholdFromConversion
            ? convAmt
            : convAmt + taxOnPretax;
          const shortfall = needFromPretax - (pretax - fromPretax);
          if (shortfall <= 0) break;
          convAmt = Math.max(0, convAmt - shortfall);
          tax     = convAmt > 0 ? yearTax(age, yr, fromPretax + convAmt, ss, annuity, rmd, taxF, otherIncTaxable, realizedGain + taxableQualYield, magiLookback) : taxNoConv;
          convTax = convAmt > 0 ? Math.max(0, tax.totalTax - taxNoConv.totalTax) : 0;
        }
        // If affordability shrank the fill, that's the binding constraint now —
        // not the bracket/IRMAA ceiling that sized the original attempt. Report the
        // reason the user can actually act on.
        if (convAmt > 0 && convAmt < convAmtBeforeShrink) convCapReason = "affordability";
        if (convAmt <= 500) {
          convAmt = 0;
          convTax = 0;
          tax = taxNoConv;
          convCapReason = null;
        }
      }

      // Step 8: Landmine detection.
      // SS torpedo: other ordinary income has pushed provisional income past the
      // IRC §86 lower threshold ($32,000 MFJ / $25,000 single), dragging SS benefits
      // into taxation (up to $0.85 per extra $1 in the phase-in range).
      const provisional = ss * 0.5 + rmd + fromPretax + convAmt + annuity + otherIncTaxable;
      const torpedoThresh = mfjAt(age) ? 32_000 : 25_000;
      const ssTorpedo     = ssTorpedoGuard && ss > 0 && provisional > torpedoThresh
        && tax.taxSS > 0;
      const irmaaTriggered = tax.irmaa > 0;
      const rmdActive     = age >= rmdAgeAt(age) && (pretax + rmd + fromPretax) > 0;

      // Update buckets.
      // The cascade draws above already include the year's tax bill (taxDue).
      // Excess RMD (forced out beyond spending + taxes) is reinvested in taxable.
      const rmdExcess = Math.max(0, rmd - (baseNeed + acaCharged + taxDue));
      // Basis consumed by the draw = draw − realized gain (the non-gain, return-
      // of-basis portion); reinvested rmdExcess is fresh money, so it's fresh
      // basis dollar-for-dollar. No growth on basis — only the balance grows below.
      const consumedBasis = fromTaxable - realizedGain;
      taxableBasis = Math.max(0, taxableBasis - consumedBasis) + rmdExcess;
      // Pay the conversion tax from the chosen source.
      // Ordered draw: taxable → cash → pre-tax. Each step can only take what's
      // actually there, so the plan genuinely runs out rather than pretending.
      let convTaxFromTaxable = 0, convTaxFromCash = 0, convTaxFromPretax = 0;
      let convToRoth = convAmt;
      if (convAmt > 0 && convTax > 0) {
        if (withholdFromConversion) {
          // Withheld out of the transfer: the full gross leaves pre-tax, but only
          // the net reaches the Roth. No other bucket moves.
          convToRoth = Math.max(0, convAmt - convTax);
          convTaxFromPretax = convTax;
        } else {
          let owed = convTax;
          convTaxFromTaxable = Math.min(owed, Math.max(0, taxable - fromTaxable));
          owed -= convTaxFromTaxable;
          convTaxFromCash = Math.min(owed, Math.max(0, cash - fromCash));
          owed -= convTaxFromCash;
          // Last resort. Reaching here means taxable+cash were exhausted, which
          // the shrink loop above already tried to avoid by cutting the conversion.
          convTaxFromPretax = Math.max(0, owed);
        }
      }

      // Pre-tax dollars spent paying the conversion tax never reach the Roth,
      // so they're an ordinary early distribution and carry §72(t) like any
      // other. The conversion itself doesn't — it's taxable, not distributed.
      // This is exactly why funding conversion tax from pre-tax under 59½ is
      // a bad trade, and the plan needs to price it rather than hide it.
      if (convTaxFromPretax > 0) {
        const convPen = earlyWithdrawalPenalty({
          separationQualifies: ruleOf55Ok,
          age, pretaxDistribution: convTaxFromPretax,
          ruleOf55, ruleOf55Share, retireAge,
          sepp72t, sepp72tStartAge: sepp72tStartAge ?? retireAge,
        });
        earlyPenalty = {
          penalty: earlyPenalty.penalty + convPen.penalty,
          exemptAmount: earlyPenalty.exemptAmount + convPen.exemptAmount,
          reason: earlyPenalty.reason || convPen.reason,
        };
      }

      const cashGrThisYr    = cashGr;
      const taxableGrThisYr = gr;
      const pretaxGrThisYr  = gr;
      const rothGrThisYr    = gr;

      cash    = Math.max(0, cash    - fromCash    - convTaxFromCash)    * (1 + cashGrThisYr);
      // NOTE (documented simplification): a taxable draw taken to PAY the conversion
      // tax would itself realize capital gains, creating a second-order tax on the
      // tax. The year's realizedGain/basis figures above are already converged
      // against the spending draw, so folding this in means another fixed point.
      // Basis is consumed proportionally below, but that extra gain is not taxed
      // this pass — it understates tax slightly in years with a large conversion
      // funded from a low-basis taxable account. Tracked, not hidden.
      const convBasisConsumed = taxable > 0
        ? convTaxFromTaxable * (taxableBasis / Math.max(taxable, 1))
        : 0;
      taxableBasis = Math.max(0, taxableBasis - convBasisConsumed);
      // Whatever the surplus didn't spend on this year's tax bill gets
      // deposited, exactly like a cashFlowEvents inflow. It arrives as basis
      // because it's already-taxed money; only later growth is gain. Without
      // this the money would simply cease to exist.
      const surplusToTaxable = Math.max(0, incomeSurplus - Math.max(0, taxDue - rmd));
      taxableBasis += surplusToTaxable;
      // The yield's tax was already funded above (it widened taxDue, which
      // widened this year's draws) — crediting it to basis here (not to the
      // balance, which grows unchanged below) is what stops it from being
      // taxed a second time as unrealized gain on a later withdrawal.
      taxableBasis += taxableYieldAmt;
      taxable = (Math.max(0, taxable - fromTaxable - convTaxFromTaxable) + rmdExcess + surplusToTaxable) * (1 + taxableGrThisYr);
      // In withholding mode, convTaxFromPretax IS convTax carved OUT of
      // convAmt (the comment a few lines up says so: "the full gross leaves
      // pre-tax... No other bucket moves") — it is not a second, additional
      // withdrawal, so subtracting both double-counts it. In from_taxable/
      // from_cash mode, convTaxFromPretax (the last-resort fallback when
      // taxable+cash are dry) IS a genuinely separate draw on top of the
      // conversion and must still be subtracted. Regression found by a
      // from-scratch engine audit — runMC's equivalent (App.jsx, withholding
      // branch) already only subtracts convAmt; this now matches it.
      const convPretaxOutflow = withholdFromConversion ? convAmt : convAmt + convTaxFromPretax;
      pretax  = Math.max(0, pretax  - fromPretax - convPretaxOutflow) * (1 + pretaxGrThisYr);
      roth    = Math.max(0, roth    - fromRoth + convToRoth) * (1 + rothGrThisYr);

      // gkWithdraw only reads lastRet's SIGN (did the portfolio gain or lose
      // last year, for the guardrail's inflation-raise gate) — the portfolio
      // glidepath rate `gr` stays directionally representative even under the
      // 3-Bucket strategy, so it's not worth a dollar-weighted blend here.
      lastRet = gr;
      // The §72(t) penalty is a real dollar leaving the plan, so lifetime tax
      // needs to carry it — otherwise "smart vs no plan" comparisons would
      // rate an early-retirement order as cheaper than it actually is.
      cTax += tax.totalTax + earlyPenalty.penalty;

      // IRMAA lookback history: this year's final MAGI (post-conversion when
      // one executed — `tax` is already the with-conversion result whenever
      // convAmt > 0) becomes the magiLookback input for the age+2 iteration.
      magiByAge.set(age, tax.magi);

      rows.push({
        age, yr,
        ss, annuityRental: annuity, fixedIncomeTotal: fixedIncome,
        // ACA, for the pre-65 UI. `acaPremium` is what the year actually
        // charged (pass 2); `acaMagi` is this year's own MAGI, which is what
        // the NEXT pass would price on. They differ by design — see the
        // shortcut note beside acaNetPremiumAt.
        acaMagi:      acaBenchToday > 0 ? Math.round(acaMagi({ magi: tax.magi, grossSocialSecurity: ss, taxableSocialSecurity: tax.taxSS })) : 0,
        acaPremium:   Math.round(acaCharged),
        acaSubsidy:   acaBenchToday > 0 ? Math.max(0, Math.round(acaBenchAt(age, iF) - acaCharged)) : 0,
        rmd, rmdActive,
        fromCash, fromTaxable, fromPretax, pretaxCapReason, convCapReason,
        convTaxFromTaxable, convTaxFromCash, convTaxFromPretax, convToRoth,
        fromRoth, rothReserveHeld, rothReserveBroken,
        conversionAmount: Math.round(convAmt), conversionTax: convTax,
        // Year-of-the-row dollars, so `taxableIncome <= bracketTopYr` is a check
        // the user can do on screen. null when no bracket target is in play.
        bracketTopYr, stdDedYr,
        fedTax: tax.fedTax, stateTax: tax.stateTax, irmaa: tax.irmaa,
        totalTax: tax.totalTax, irmaaFull: tax.irmaaFull,
        // IRC §72(t) additional tax gets its own line, never folded into
        // fedTax, so the user can see the cost of retiring before 59½ rather
        // than wondering why their effective rate looks high.
        earlyPenalty: earlyPenalty.penalty,
        earlyPenaltyReason: earlyPenalty.reason,
        earlyPenaltyExempt: earlyPenalty.exemptAmount,
        effectiveRate: tax.effectiveRate, marginalBracket: tax.marginalBracket,
        // Federal bracket ladder (this year's indexed array), deduction, and
        // ordinary fed tax — for the Tax Details modal's bracket analysis.
        fedBrackets: tax.fedBrackets, deduction: tax.deduction, fedOrdinary: tax.fedOrdinary,
        taxableIncome: tax.taxableIncome, totInc: tax.totInc, magi: Math.round(tax.magi),
        realizedGain: Math.round(realizedGain), ltcgTax: tax.ltcgTax, niit: tax.niit, taxSS: tax.taxSS,
        // Forced RMD beyond what spending + taxes consumed; reinvested into
        // the taxable bucket above. Emitted here rather than left internal
        // because the Pre-Tax tooltip was recomputing it as
        // `rmd - (needFromPort + irmaaFull)`.
        //
        // That duplicate agreed exactly in ordinary years, but not in Roth
        // conversion years, and by up to $32k on a test profile. `taxDue`
        // above converges on the no-conversion tax (the conversion's own tax
        // is funded separately, via convTaxFrom*), while the row's
        // `irmaaFull` is the with-conversion figure. So the tooltip was
        // subtracting the conversion tax a second time and understating how
        // much RMD got reinvested.
        //
        // This value is the one that actually moved money (`taxable +=
        // rmdExcess` above), so it's the authoritative one. One formula, one
        // owner: the engine.
        rmdSurplus: Math.round(rmdExcess),
        landmines: { ssTorpedo, irmaaTriggered, rmdActive },
        cashEnd:    Math.round(cash),
        taxableEnd: Math.round(taxable),
        pretaxEnd:  Math.round(pretax),
        rothEnd:    Math.round(roth),
        // Every input the *End figures above were built from, so a UI
        // tooltip can show the full "Start − Draw [− ConvTax] [+ reinvested]
        // = pre-growth, × (1+rate) = End" chain per bucket without
        // re-deriving any of it — see the cashStart/etc. snapshot comment
        // above and CLAUDE.md rule 8.
        cashStart:    Math.round(cashStart),
        taxableStart: Math.round(taxableStart),
        pretaxStart:  Math.round(pretaxStart),
        rothStart:    Math.round(rothStart),
        gr: taxableGrThisYr,     // == pretaxGrThisYr == rothGrThisYr this year
        cashGr: cashGrThisYr,
        convPretaxOutflow: Math.round(convPretaxOutflow),
        surplusToTaxable: Math.round(surplusToTaxable),
        totalPort:  Math.round(cash + taxable + pretax + roth),
        spending:   Math.round(spSmiled),
        // The smile multiplier actually applied to this year's spend,
        // published so the table can disclose it where the number is shown
        // (a user suspected the smile was padding his spending and could
        // neither find the control nor see its effect). Display shouldn't
        // recompute this from its own copy of the formula — that's how the
        // two drift apart.
        smileFactor: smileFactor,
        smileBase:  Math.round(sp),
        housingCost: Math.round(housingCost),
        carveoutCost: Math.round(carveoutCost),
        eventCost: Math.round(ev.total),
        // Advisory, not charged to any draw above. Renamed from
        // `healthcareCost` so no caller mistakes it for a funded obligation
        // and folds it back into a funding identity (withdrawal.test.js did
        // exactly that).
        healthcareRisk: Math.round(hcRisk),
        eventInflow: Math.round(ev.inflow),
        eventLabels: ev.hits.map(h => h.label),
        otherIncome: Math.round(otherIncTotal),
        needFromPort: Math.round(baseNeed + acaCharged),
        // Gross portfolio outflow for spending + taxes. The cascade draws
        // already fund the tax bill, so don't add tax on top; RMD is a real
        // outflow too. In a conversion year the conversion's OWN tax is a
        // separate real outflow (convTaxFrom*, funded per taxFunding) that
        // must be added here too — omitting it understated every downstream
        // reader (this table's Total Draw, the WR% card, the summary table,
        // PrintReport) by exactly the conversion-tax funding draw.
        totalWithdrawal: Math.round(rmd + fromCash + fromTaxable + fromPretax + fromRoth
          + convTaxFromTaxable + convTaxFromCash + convTaxFromPretax),
      });
    }

    const last = rows[rows.length - 1] || {};
    return {
      rows,
      totalTax:     cTax,
      finalPretax:  last.pretaxEnd  || 0,
      finalRoth:    last.rothEnd    || 0,
      finalCash:    last.cashEnd    || 0,
      finalTaxable: last.taxableEnd || 0,
    };
  }

  // ACA is a two-pass year, for the same reason the IRMAA conversion is
  // re-sized: the premium depends on MAGI, MAGI depends on the draws, and the
  // draws depend on the premium. Pass 1 charges nothing and reports MAGI; the
  // schedule is priced from that MAGI; pass 2 charges it. Stop at two passes —
  // the residual move in pass 2's MAGI is the documented shortcut, and solving
  // it inside the year's fixed point is the upgrade.
  //
  // BOTH scenarios run it. The smart-vs-naive comparison prices the withdrawal
  // ORDER, so a premium only one side pays leaves the extra draws that fund it
  // inflating smart's tax — the "savings" figure would count a cost naive never
  // had. Each scenario is priced from its own pass-1 MAGI, since its draws differ.
  const acaScheduleFor = (scenario) => {
    const schedule = new Map();
    for (const r of scenario.rows) {
      if (!acaCoveredAt(r.age)) continue;
      const iF = Math.pow(1 + infR, r.yr - BASE_YEAR);
      const { premium } = acaNetPremiumAt(
        r.age, iF, r.yr,
        acaMagi({ magi: r.magi, grossSocialSecurity: r.ss, taxableSocialSecurity: r.taxSS }),
      );
      schedule.set(r.yr, premium);
    }
    return schedule;
  };
  const withAca = (isSmart) => {
    const first = runScenario(isSmart);
    if (acaBenchToday <= 0) return first;
    const schedule = acaScheduleFor(first);
    return schedule.size ? runScenario(isSmart, schedule) : first;
  };

  const smart = withAca(true);
  const naive = withAca(false);

  const summary = {
    lifetimeTaxSmart:    smart.totalTax,
    lifetimeTaxNaive:    naive.totalTax,
    taxSavings:          naive.totalTax - smart.totalTax,
    finalRothSmart:      smart.finalRoth,
    finalRothNaive:      naive.finalRoth,
    irmaaYearsTriggered: smart.rows.filter(r => r.landmines.irmaaTriggered).length,
    ssTorpedoYears:      smart.rows.filter(r => r.landmines.ssTorpedo).length,
  };

  return { smart, naive, summary };
}

function emptySummary() {
  return {
    lifetimeTaxSmart: 0, lifetimeTaxNaive: 0, taxSavings: 0,
    finalRothSmart: 0, finalRothNaive: 0,
    irmaaYearsTriggered: 0, ssTorpedoYears: 0,
  };
}
