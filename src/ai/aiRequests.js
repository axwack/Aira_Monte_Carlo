/**
 * Every AI prompt and every check on an AI answer, in one pure file.
 *
 * The browser (own-key calls) and the Cloudflare Function (credit calls) both
 * import this, so the two paths cannot drift. No React, no DOM, no network.
 *
 * The rule: AiRA calculates, the AI explains. A figure the AI writes must match
 * a figure AiRA sent it; a live update must carry a link Google returned.
 */

// "Fiduciary" is deliberately absent: it names a legal duty this product does
// not assume. disclaimers.test.js keeps it out.
export const AIRA_PERSONA = "You are Aira, a retirement planning assistant. You explain a plan the user has already modelled themselves. This is educational information about their own figures — NOT personalised financial, investment, tax, or legal advice, and never a recommendation to buy, sell, or hold any security. Present findings as observations and trade-offs to raise with a licensed professional, not as instructions to act on. Be honest about uncertainty and about what the model cannot see.";

const usd = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;
const sumOf = (accounts, category) => (accounts || []).filter((a) => a.category === category).reduce((s, a) => s + (Number(a.balance) || 0), 0);

// ─── Plan facts ──────────────────────────────────────────────────────────────

/** The plan as labelled lines. The one description of a plan any prompt gets. */
export function planFacts(values = {}, mc = null) {
  const v = values, sp = v.spouse;
  const accounts = [["Pre-tax", "pretax"], ["Roth", "roth"], ["Taxable", "taxable"], ["Cash", "cash"], ["HSA", "hsa"]]
    .map(([label, key]) => [label, sumOf(v.accounts, key)]).filter(([, n]) => n > 0)
    .map(([label, n]) => `${label} ${usd(n)}${v.port > 0 ? ` (${Math.round((n / v.port) * 100)}%)` : ""}`);
  const x = v.results || {};
  return [
    `SWR: ${Number.isFinite(v.wrPct) ? v.wrPct.toFixed(1) : "N/A"}% | MC success: ${mc ? (mc.rate * 100).toFixed(1) : "N/A"}%`,
    `Portfolio: ${usd(v.port)}${accounts.length ? ` | ${accounts.join(" | ")}` : ""}`,
    `Spending: ${usd(v.sp)}/yr in today's dollars`,
    `Age: ${v.currentAge} | Retire: ${v.retireAge} | Plan to: ${v.endAge ?? "N/A"} | State: ${v.stateOfResidence || "unknown"} | Filing: ${v.filingStatus || "mfj"}`,
    v.ssb > 0 && `Social Security: ${usd(v.ssb)}/yr from age ${v.ssAge}`,
    sp?.enabled && sp.ssb > 0 && `Spouse Social Security: ${usd(sp.ssb)}/yr from age ${sp.ssAge}`,
    v.propIncome > 0 && `Rental income: ${usd(v.propIncome)}/yr`,
    v.mortBalance > 0 && `Mortgage: ${usd(v.mortBalance)} at ${v.mortRate}%`,
    x.lifetimeTax > 0 && `Lifetime tax, future dollars: ${usd(x.lifetimeTax)}`,
    x.firstWithdrawal > 0 && `First-year withdrawal: ${usd(x.firstWithdrawal)}`,
    x.conversions > 0 && `Planned Roth conversions, total: ${usd(x.conversions)}`,
  ].filter(Boolean).join("\n");
}

// ─── Figure check ────────────────────────────────────────────────────────────

const SCALE = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 };
const RULE_NAMES = /\b40[13]\s*\(?[kb]\)?|\b457\s*\(?b\)?|\b72\s*\(t\)|\bRule of 55\b|\bSECURE(?: Act)? 2\.0\b|\bForm \d+\b/gi;
const NUMBER_WORDS = /\b(?:doubl|tripl|quadrupl|halv)\w*|\b(?:half|twice|thrice|one-third|two-thirds|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b/i;

/** Figures in a text: the value, its unit, and how far off a rounded match may be. */
export function figuresIn(text) {
  const clean = String(text || "").replace(RULE_NAMES, " ");
  return [...clean.matchAll(/(\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(%|percent\b|(?:k|m|b|thousand|million|billion)\b)?/gi)].map((m) => {
    const digits = m[2].replace(/,/g, ""), unit = (m[3] || "").toLowerCase(), scale = SCALE[unit] || 1;
    const decimals = (digits.split(".")[1] || "").length;
    const zeros = !decimals && m[1] && scale === 1 ? (digits.match(/0+$/)?.[0].length || 0) : 0;
    return {
      value: Number(digits) * scale,
      kind: m[1] ? "$" : unit === "%" || unit === "percent" ? "%" : "n",
      // "$2.8M" stands for anything that rounds to it; "$48,000" for anything within $500, never more than 2% off.
      slack: Math.min(0.5 * 10 ** (zeros - decimals), Number(digits) * 0.02) * scale,
    };
  });
}

/** True when every figure in `text` matches a figure in `facts`, allowing rounding. */
export function figuresSupported(text, facts) {
  if (/\b(?:doubl|tripl|quadrupl|halv)\w*|\b(?:half|twice|thrice)\b/i.test(text)) return false;
  const known = figuresIn(facts);
  return figuresIn(text).every((f) => known.some((k) =>
    (k.kind === f.kind || (f.kind !== "%" && k.kind !== "%" && (f.kind === "n" || k.kind === "n")))
    && Math.abs(k.value - f.value) <= (f.kind === "n" ? 0 : f.slack) + 1e-9));
}

// ─── Action Plan notes ───────────────────────────────────────────────────────

export function notesRequest(facts, cards) {
  const list = cards.map((c) => `[${c.id}] ${String(c.priority).toUpperCase()} | ${c.category}: ${c.action} ${c.reason || ""}`).join("\n");
  return {
    system: `${AIRA_PERSONA} Be specific and concise.`,
    user: `Plan facts:\n${facts}\n\nCards:\n${list}\n\nFor each card, write a 1-2 sentence aiNote explaining why it matters for this plan. Use only figures that appear above, copied exactly. Never calculate, estimate or bring in a figure, limit, year or threshold of your own. If you have nothing specific to add, return an empty aiNote.`,
    declaration: {
      name: "annotate_cards",
      description: "Annotate the existing action cards",
      parameters: {
        type: "object",
        properties: {
          annotated: {
            type: "array",
            items: { type: "object", properties: { id: { type: "string" }, aiNote: { type: "string" } }, required: ["id", "aiNote"] },
          },
        },
        required: ["annotated"],
      },
    },
  };
}

/** AiRA's own cards plus the notes that pass. The AI can never add a card. */
export function mergeNotes(cards, args, facts) {
  const notes = Object.fromEntries((args?.annotated || []).map((a) => [a.id, String(a.aiNote || "").trim()]));
  return cards.map((c) => {
    const note = notes[c.id];
    const ok = !!note && figuresSupported(note, `${facts}\n${c.action} ${c.reason || ""} ${c.deadline || ""}`);
    return { ...c, aiChecked: true, aiNote: ok ? note : null, aiHidden: !!note && !ok };
  });
}

// ─── Live Updates ────────────────────────────────────────────────────────────

/** Topics to search. Yearly IRS, SSA and Medicare limits are not here: AiRA's checked table has them. */
export function liveTopics(values = {}, now = new Date()) {
  const y = now.getFullYear(), years = `${y} ${y + 1}`, state = values.stateOfResidence;
  return [
    `new federal retirement account law changes taking effect ${years}`,
    `Social Security trust fund depletion projection and reform proposals ${years}`,
    `current US CPI inflation rate and Federal Reserve interest rate decision ${y}`,
    `current 10-year Treasury yield and I bond rate ${y}`,
    ...((values.currentAge || 0) >= 55 ? [`national average cost of assisted living and nursing home care ${y}`] : []),
    ...(state ? [`${state} income tax on retirement income and Social Security ${years}`, `${state} senior property tax relief ${years}`] : []),
  ];
}

export function livePrompt(values, now = new Date()) {
  const today = now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return `${AIRA_PERSONA}\n\nToday is ${today}.\n\nREADER: age ${values.currentAge}, planning to retire at ${values.retireAge}, state ${values.stateOfResidence || "unknown"}, filing ${values.filingStatus || "mfj"}.\n\nUse Google Search on each topic. Prefer official sources (irs.gov, ssa.gov, cms.gov, medicare.gov, treasurydirect.gov, bls.gov, state sites).\n\nTOPICS:\n${liveTopics(values, now).map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nReturn ONLY a valid JSON array between <cards> and </cards> tags. Each object:\n{ "priority": "yellow|green", "category": "short name", "action": "one sentence saying what changed or what the figure is now, with the year it applies to", "reason": "one sentence on why someone in this position might care", "deadline": "when it takes effect", "aiNote": "the exact figure or rule, as the page states it", "source": "domain of the page, such as ssa.gov" }\n\nRules: only facts you found by searching just now; state the year each figure applies to; do not calculate anything; do not tell the reader what to do; at most 8 cards.`;
}

/** Top-level {...} objects in a JSON array text, with their positions. Survives a truncated tail. */
function objectSpans(text) {
  const out = [];
  let depth = 0, start = -1, inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) { if (c === "\\") i++; else if (c === '"') inString = false; continue; }
    if (c === '"') { if (depth) inString = true; }
    else if (c === "{") { if (depth++ === 0) start = i; }
    else if (c === "}" && depth && --depth === 0) out.push([start, i + 1]);
  }
  return out;
}

const httpUrl = (u) => /^https?:\/\//i.test(String(u || "")) ? String(u) : null;
const domain = (s) => String(s || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/\s]/)[0];

/**
 * Cards from a grounded Gemini candidate. A card survives only with a link from
 * Google's own results: one Google tied to that card's words, or a returned page
 * on the site the card names. What the model types as a source is never trusted alone.
 */
export function parseLiveCards(candidate, now = new Date()) {
  const text = (candidate?.content?.parts || []).map((p) => p.text || "").join("");
  const meta = candidate?.groundingMetadata || {};
  const pages = (meta.groundingChunks || []).map((c) => ({ url: httpUrl(c.web?.uri), title: c.web?.title || "" }));
  const supports = (meta.groundingSupports || []).flatMap((s) => {
    const at = s.segment?.text ? text.indexOf(s.segment.text) : -1;
    return at < 0 ? [] : [{ from: at, to: at + s.segment.text.length, pages: (s.groundingChunkIndices || []).map((i) => pages[i]).filter((p) => p?.url) }];
  });
  const cards = objectSpans(text).flatMap(([from, to], i) => {
    let c;
    try { c = JSON.parse(text.slice(from, to)); } catch { return []; }
    if (!c?.action || !c?.category) return [];
    const cited = supports.filter((s) => s.from < to && s.to > from).flatMap((s) => s.pages);
    const named = domain(c.source);
    const sameSite = named.includes(".") ? pages.filter((p) => p.url && (domain(p.title) === named || domain(p.title).endsWith(`.${named}`) || domain(p.url) === named)) : [];
    const links = [...cited, ...sameSite].filter((p, n, all) => all.findIndex((q) => q.url === p.url) === n).slice(0, 3);
    if (!links.length) return [];
    return [{
      id: `live-${i}`, isLiveData: true, aiGenerated: true,
      priority: c.priority === "green" ? "green" : "yellow",
      category: String(c.category), action: String(c.action), reason: String(c.reason || ""),
      deadline: String(c.deadline || ""), aiNote: String(c.aiNote || ""),
      links, checkedOn: now.toISOString().slice(0, 10),
    }];
  });
  return { cards: cards.slice(0, 8), searchHtml: cards.length ? meta.searchEntryPoint?.renderedContent || "" : "" };
}

// ─── Plan in Plain English: AI wording ───────────────────────────────────────

const BLANK = /\{\{([\w.]+)\}\}/g;

export function wordingPrompt(findings) {
  return `${AIRA_PERSONA}\n\nRewrite these findings about one retirement plan as a short, connected explanation for a reader aged 50 to 65 with no finance background. Plain words, 2 to 4 short paragraphs, no headings or lists.\n\nFINDINGS:\n${findings.map((f) => `- ${f}`).join("\n")}\n\nRules:\n- Figures are blanks such as {{retire_later.after}}. Copy a blank exactly where its figure belongs. Never write a digit, a number word or a comparison such as "double" or "half".\n- Use only the reasons given. Do not add a cause, a finding, a verdict or advice.\n- Keep each before and after blank in the order given.\n- Say "in your plan, this changes", never "you should".`;
}

/** The AI's wording with AiRA's figures filled in, or null when it broke a rule. */
export function checkWording(text, vars) {
  const t = String(text || "").trim();
  if (!t) return null;
  const outside = t.replace(BLANK, " ");
  if (/[\d{}]/.test(outside) || NUMBER_WORDS.test(outside)) return null;
  if (/\byou (?:should|must|need to|ought to)\b|\bguarantee/i.test(outside)) return null;
  if ([...t.matchAll(BLANK)].some(([, k]) => !(k in vars))) return null;
  return fillBlanks(t, vars);
}

export const fillBlanks = (text, vars) => text.replace(BLANK, (_, k) => vars[k]);
