import { SENSITIVITY_FACTORS } from "../engine/scenarioRuns.js";
import { OUTCOME_CUTOFFS } from "../Outcome.jsx";
import { fillBlanks } from "../ai/aiRequests.js";

/**
 * "Your Plan in Plain English": the findings behind the page.
 *
 * AiRA's simulator produces every figure. This file decides which changes to
 * try, how to describe the size of each result, and the standard sentences.
 * Sentences hold {{blanks}}; `vars` holds the figures. The AI wording gets the
 * sentences only, so it never sees or types a figure.
 */

export const REVIEW_PATHS = 500;
const SEED = 43; // runSimulation's seed

const scaleSpending = (p, k) => ({
  ...p, sp: Math.round((p.sp || 0) * k),
  gkFloor: Math.round((p.gkFloor || 0) * k), gkCeiling: Math.round((p.gkCeiling || 0) * k),
});

/** Social Security paid at `age` as a share of the full-retirement-age benefit. */
export function claimFactor(age, birthYear) {
  const y = Number(birthYear) || 1960;
  const fra = y >= 1960 ? 67 : y <= 1954 ? 66 : 66 + (y - 1954) * 2 / 12;
  const months = Math.round((age - fra) * 12);
  if (months >= 0) return 1 + Math.min(months, Math.round((70 - fra) * 12)) * (2 / 3) / 100;
  const early = -months;
  return 1 - Math.min(early, 36) * (5 / 9) / 100 - Math.max(0, early - 36) * (5 / 12) / 100;
}

const birthYearOf = (p) => Number(String(p.dob || "").slice(0, 4)) || p.birthYear;

/** Changes a person can choose. `why` is the cause and trade-off, true by construction. */
export const LEVERS = [
  { id: "retire_later", label: "Retire 1 Year Later", why: "You draw on savings for one fewer year. The trade-off is another year of work.",
    when: (p) => p.currentAge < p.retireAge && p.retireAge + 1 < p.endAge, apply: (p) => ({ ...p, retireAge: p.retireAge + 1 }) },
  { id: "retire_sooner", label: "Retire 1 Year Sooner", why: "You draw on savings for one more year. The trade-off is less time to save, in exchange for an earlier start.",
    when: (p) => p.retireAge - 1 > p.currentAge, apply: (p) => ({ ...p, retireAge: p.retireAge - 1 }) },
  { id: "spend_less", label: "Spend 5% Less Each Year", why: "Less comes out of savings every year. The trade-off is a smaller budget.",
    when: (p) => p.sp > 0, apply: (p) => scaleSpending(p, 0.95) },
  { id: "spend_more", label: "Spend 5% More Each Year", why: "More comes out of savings every year, in exchange for a larger budget.",
    when: (p) => p.sp > 0, apply: (p) => scaleSpending(p, 1.05) },
  { id: "claim_70", label: "Claim Social Security At 70", why: "Each check is larger for life. The trade-off is drawing more from savings until the checks start.",
    when: (p) => p.ssb > 0 && p.currentAge < p.ssAge && p.ssAge < 70 && p.endAge > 70,
    apply: (p) => ({ ...p, ssAge: 70, ssb: Math.round(p.ssb * claimFactor(70, birthYearOf(p)) / claimFactor(p.ssAge, birthYearOf(p))) }) },
];

const RISK_WHY = {
  inflation: "Your costs would rise faster than planned.",
  equity_mix: "A smaller share of savings would be in stocks during retirement.",
  spending: "More would come out of savings every year.",
  ss_cola: "Your Social Security checks would buy less over time.",
  pre_equity: "A smaller share of savings would be in stocks while you work.",
};
const RISK_LABEL = {
  inflation: "Inflation Runs 1 Point Higher", equity_mix: "10 Points Less Stock In Retirement", spending: "You Spend 10% More Than Planned",
  ss_cola: "Social Security Raises Run 1 Point Lower", pre_equity: "10 Points Less Stock While Working",
};

/**
 * How big a change is. Strong plans barely move on success rate, so when every
 * change is under 2 points (or the plan is at 95% or more) size comes from the
 * typical ending balance. Cutoffs are judgment calls; the page shows both figures.
 */
export function sizeOf(before, after, byBalance) {
  const move = byBalance
    ? Math.abs(after.end - before.end) / Math.max(before.end, 1)
    : Math.abs(after.rate - before.rate);
  const [small, large] = byBalance ? [0.05, 0.15] : [0.02, 0.05];
  return move + 1e-9 >= large ? "large" : move + 1e-9 >= small ? "small" : "same";
}

const todayDollars = (v, p) => Math.max(0, Math.round((v || 0) / Math.pow(1 + (Number(p.inf) || 0) / 100, Math.max(0, p.endAge - p.currentAge))));
const pctText = (r) => `${(r * 100).toFixed(1)}%`;

/**
 * Runs the review. `simulate(params, paths, seed)` is runMC's shape and
 * `lifetimeTax(params)` a number. Awaits between runs so the page stays usable.
 */
export async function reviewPlan({ params, simulate, lifetimeTax, onProgress = () => {}, paths = REVIEW_PATHS }) {
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const levers = LEVERS.filter((l) => l.when(params));
  const risks = SENSITIVITY_FACTORS.filter((f) => (f.id !== "pre_equity" || params.currentAge < params.retireAge) && (f.id !== "ss_cola" || params.ssb > 0));
  const total = 1 + levers.length + risks.length + 1 + Math.ceil(Math.log2(Math.max(2, params.sp * 2.7 / 1000)));
  let done = 0;
  const step = async () => { onProgress(Math.min(1, ++done / total)); await pause(); };
  const measure = async (p, withTax) => {
    const r = simulate(p, paths, SEED);
    // Same yardstick for every run: the plan's own inflation, even when the run tests higher inflation.
    const out = { rate: r.rate, end: todayDollars(r.term?.p50, params), tax: withTax ? Math.round(lifetimeTax(p) || 0) : null };
    await step();
    return out;
  };

  const base = await measure(params, true);
  const run = async (list, withTax) => {
    const out = [];
    for (const l of list) out.push({ id: l.id, label: l.label, why: l.why, after: await measure(l.apply(params), withTax) });
    return out;
  };
  const changes = await run(levers, true);
  const threats = await run(risks.map((f) => ({ ...f, label: RISK_LABEL[f.id] || f.label, why: RISK_WHY[f.id] || "" })), false);

  const byBalance = base.end > 0 && (base.rate >= 0.95 || changes.every((c) => Math.abs(c.after.rate - base.rate) < 0.02));
  const order = { large: 0, small: 1, same: 2 };
  const sized = changes.map((c) => ({ ...c, size: sizeOf(base, c.after, byBalance) })).sort((a, b) => order[a.size] - order[b.size]);
  const harm = (t) => (byBalance ? (base.end - t.after.end) / Math.max(base.end, 1) : base.rate - t.after.rate);
  const worst = threats.filter((t) => harm(t) > 0).sort((a, b) => harm(b) - harm(a))[0];
  const risk = worst ? { ...worst, size: sizeOf(base, worst.after, byBalance) } : null;

  return { base, changes: sized, risk: risk?.size === "same" ? null : risk, byBalance, spendable: await spendable(params, simulate, paths, step) };
}

/** The most yearly spending that still lasts in 85 of 100 runs, or null when spending doesn't drive the plan. */
async function spendable(params, simulate, paths, step) {
  const target = OUTCOME_CUTOFFS.lasts / 100;
  // Whole thousands, so the figure shown is one that was actually simulated.
  let lo = Math.ceil(params.sp * 0.3 / 1000), hi = Math.ceil(params.sp * 3 / 1000);
  const ok = (k) => simulate(scaleSpending(params, (k * 1000) / params.sp), paths, SEED).rate >= target;
  if (!(params.sp > 0) || ok(hi) || !ok(lo)) return null;
  await step();
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) lo = mid; else hi = mid;
    await step();
  }
  return lo * 1000;
}

const money = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Standard sentences with blanks, and the figures that fill them. */
export function describeReview(review, params) {
  const { base, changes, risk, byBalance, spendable: most } = review;
  const vars = {}, items = {};
  const add = (id, label, why, after) => {
    Object.assign(vars, {
      [`${id}.label`]: label, [`${id}.before`]: pctText(base.rate), [`${id}.after`]: pctText(after.rate),
      [`${id}.end_before`]: money(base.end), [`${id}.end_after`]: money(after.end),
    });
    const balance = `the typical ending balance from {{${id}.end_before}} to {{${id}.end_after}} in today's dollars`;
    const success = `the success rate from {{${id}.before}} to {{${id}.after}}`;
    items[id] = `${`{{${id}.label}}`}: in your plan, this changes ${byBalance ? `${balance}, and ${success}` : `${success}, and ${balance}`}. ${why}`;
  };
  changes.forEach((c) => add(c.id, c.label, c.why, c.after));
  if (risk) add(`risk_${risk.id}`, risk.label, risk.why, risk.after);
  if (most) {
    Object.assign(vars, { "spend.now": money(params.sp), "spend.most": money(most) });
    items.spendable = most >= params.sp
      ? "You entered {{spend.now}} a year. Spending of up to about {{spend.most}} a year would still last in at least {{spend.runs}} of {{all.runs}} runs."
      : "You entered {{spend.now}} a year. Spending would need to be about {{spend.most}} a year to last in at least {{spend.runs}} of {{all.runs}} runs.";
    Object.assign(vars, { "spend.runs": String(OUTCOME_CUTOFFS.lasts), "all.runs": "100" });
  }
  return { items, vars, text: Object.fromEntries(Object.entries(items).map(([k, t]) => [k, fillBlanks(t, vars)])) };
}

/** What the success rate means, in sentences. */
export function whereYouStand(mc, params) {
  const lasts = mc.rate < 1 ? Math.min(99.9, Math.round(mc.rate * 1000) / 10) : 100, short = Math.round((100 - lasts) * 10) / 10;
  const out = [`AiRA ran your plan through ${mc.N.toLocaleString("en-US")} simulated markets. Your money lasted to age ${params.endAge} in ${lasts}% of them.`];
  if (short > 0) {
    const guaranteedIncome = params.ssb > 0 ? " Social Security would still be paid, but savings would be gone." : "";
    out.push(`In the other ${short}%, savings ran out before then${mc.medianExhaustAge ? `, typically around age ${Math.round(mc.medianExhaustAge)}` : ""}.${guaranteedIncome}`);
  }
  if (mc.rate * 100 < OUTCOME_CUTOFFS.tight) {
    out.push("This is a projection, not a verdict, and there is time to adjust it. The changes below show what moves it. A licensed financial professional can look at your full situation with you.");
  } else out.push("This is a projection based on what you entered. It is not a promise.");
  return out;
}

/** The inputs that decide the result, with the ones worth a second look flagged. Steps are Plan Inputs pages. */
export function checkInputs(p, steps) {
  const joint = p.filingStatus !== "single";
  const funded = (p.accounts || []).filter((a) => a.balance > 0);
  const row = (label, value, step, flag) => ({ label, value, step, flag: flag || null });
  const rows = [
    row("Your Age And Retirement Age", `${p.currentAge}, retiring at ${p.retireAge}`, steps.you, !p.dob && "No birth date entered, so ages are approximate."),
    row("Plan Lasts To Age", String(p.endAge), steps.you, p.endAge < 85 && "Many people live past this age."),
    row("Savings", `${money(p.port || 0)} in ${funded.length} account${funded.length === 1 ? "" : "s"}`, steps.savings, !(p.port > 0) && "No savings entered."),
    row("Yearly Spending", `${money(p.sp || 0)} in today's dollars`, steps.spending, !(p.sp > 0) ? "No spending entered." : p.sp < 20000 ? "This is low. Check that it is a yearly figure." : null),
    row("Social Security", p.ssb > 0 ? `${money(p.ssb)} a year from age ${p.ssAge}` : "None", steps.income, !(p.ssb > 0) && "None entered. Is that right?"),
    joint && row("Spouse Or Partner", p.spouse?.enabled ? `${money(p.spouse.ssb || 0)} a year from age ${p.spouse.ssAge}` : "Not included", steps.income,
      !p.spouse?.enabled ? "You file jointly, but no spouse is included." : !(p.spouse.ssb > 0) ? "No Social Security entered for your spouse." : null),
    row("Pensions And Other Income", (p.otherIncomes || []).length ? `${p.otherIncomes.length} entered` : "None", steps.income, !(p.otherIncomes || []).length && "None entered. A forgotten pension changes everything below."),
    row("Inflation", `${p.inf}% a year`, steps.settings, (p.inf < 1.5 || p.inf > 5) && "This is outside the usual range."),
  ].filter(Boolean);
  return rows.sort((a, b) => !!b.flag - !!a.flag);
}
