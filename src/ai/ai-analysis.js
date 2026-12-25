/**
 * ai-analysis.js — Direct Gemini API calls from the browser
 *
 * Each user provides their own Gemini API key via Profile → Assumptions.
 * No server proxy needed — calls go directly to Google's API.
 *
 * Get a free key at: https://aistudio.google.com/app/apikey
 *
 * Path A billing stub:
 *   Set BILLING_ENABLED = true to activate credit checks + deductions.
 *   False (default) = pure BYOK — existing behavior, no changes.
 */

import { useState, useEffect, useCallback } from "react";
import { planFacts, notesRequest, mergeNotes, livePrompt, parseLiveCards, wordingPrompt } from "./aiRequests.js";
import { plainText, helpContext, HELP_CHAT_RULES } from "../helpChat.js";
import { initialWRpct } from "../engine/initialWR.js";
import { hasEnoughCredits, deductCredits, MIN_CREDITS_TO_RUN, getStoredJWT, fetchCreditBalance, syncCreditBalance } from "../billing/credits.js";
// Billing mode flag. Flip to true when Path A (token-resale) goes live.
// When false, all credit logic is bypassed — pure BYOK, no code path changes.
export const BILLING_ENABLED = true;

// Billing proxy — routes all AI calls through /api/analyze when
// BILLING_ENABLED = true. The Worker verifies the JWT, deducts credits from
// D1, and calls Gemini with the server-side key, so the user's BYOK key
// isn't needed.

async function callViaProxy(type, data) {
  const jwt = getStoredJWT();
  if (!jwt) throw new Error("Not authenticated — please purchase AiRA credits to continue.");
  const res = await fetch("/api/analyze", {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt}` },
    // The server can't compute the withdrawal rate, so every plan goes up with it.
    body:    JSON.stringify({ type, ...data, ...(data.values && { values: { wrPct: wrOf(data.values), ...data.values } }) }),
  });
  if (res.status === 401) throw new Error("Session expired — please log in again.");
  if (res.status === 402) throw new Error("Insufficient AiRA credits. Please purchase more.");
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `API error ${res.status}`);
  }
  const result = await res.json();
  // Sync balance from the server's response to avoid a second round-trip.
  // Fall back to a live fetch if the server didn't include the remaining balance
  // (e.g. BYOK mode or deduction failed non-fatally).
  if (typeof result._credits_remaining === "number") {
    syncCreditBalance(result._credits_remaining);
  } else {
    fetchCreditBalance();
  }
  return result;
}

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Pricing & session usage tracking

// $ per 1M tokens. Google AI Studio public pricing — update as Google revises.
// Thinking ("thoughts") tokens are billed at the output rate.
// Not verified for the rolling aliases and the 3.x line — these are the
// published 2.5-family rates, carried over because an alias currently
// resolves to a model in that family. They only drive the BYOK "session
// cost" badge, an estimate for the user's own info. Real billing doesn't
// depend on this table — credits are metered on token counts read from each
// response's usageMetadata. Check https://ai.google.dev/pricing before
// quoting these numbers to anyone.
export const GEMINI_PRICING = {
  "gemini-flash-latest":      { inputPerM: 1.50,  outputPerM: 7.50  },   // from 2027-01-01
  "gemini-3.8-flash":         { inputPerM: 1.50,  outputPerM: 7.50  },
  "gemini-pro-latest":        { inputPerM: 1.25,  outputPerM: 10.00 },
  "gemini-flash-lite-latest": { inputPerM: 0.10,  outputPerM: 0.40  },
  "gemini-3.7-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.6-flash":         { inputPerM: 1.50,  outputPerM: 7.50  },
  "gemini-3.5-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.5-flash-lite":    { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.1-flash-lite":    { inputPerM: 0.25,  outputPerM: 1.50  },
  "gemini-2.5-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-2.5-pro":           { inputPerM: 1.25,  outputPerM: 10.00 },
  "gemini-2.5-flash-lite":    { inputPerM: 0.10,  outputPerM: 0.40  },
};

const USAGE_STORAGE_KEY = "airaAiUsage.v1";
const USAGE_MAX_RECORDS = 1000;  // Cap to prevent unbounded localStorage growth.

function _loadPersistedUsage() {
  try {
    const raw = typeof localStorage !== "undefined" && localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-USAGE_MAX_RECORDS) : [];
  } catch { return []; }
}

function _persistUsage() {
  try {
    if (typeof localStorage === "undefined") return;
    const trimmed = _usageRecords.slice(-USAGE_MAX_RECORDS);
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch { /* quota exceeded or storage disabled — silently drop */ }
}

const _usageRecords = _loadPersistedUsage();
const _usageListeners = new Set();

/* Whole dollars, grouped, never abbreviated — matches `fmtDollar` in App.jsx.
 * Duplicated rather than imported because App.jsx imports from this module, so
 * importing back would be circular. Keep the two in step. */
const fmtDollar = (n) => `$${Math.round(n).toLocaleString()}`;

export function calcCost(model, inputTokens, outputTokens) {
  const p = GEMINI_PRICING[model] || GEMINI_PRICING[DEFAULT_GEMINI_MODEL];
  return (inputTokens / 1e6) * p.inputPerM + (outputTokens / 1e6) * p.outputPerM;
}

function _notify() {
  _usageListeners.forEach(l => { try { l(); } catch { /* ignore */ } });
}

function recordUsage(model, fnLabel, usage) {
  if (!usage) return null;
  const promptTokens   = usage.promptTokenCount      || 0;
  const outputTokens   = usage.candidatesTokenCount  || 0;
  const thoughtsTokens = usage.thoughtsTokenCount    || 0;
  // Thinking tokens bill at the output rate.
  const billableOutput = outputTokens + thoughtsTokens;
  const totalTokens    = usage.totalTokenCount || (promptTokens + billableOutput);
  const costUsd        = calcCost(model, promptTokens, billableOutput);
  const rec = { ts: Date.now(), model, fnLabel, promptTokens, outputTokens, thoughtsTokens, totalTokens, costUsd };
  _usageRecords.push(rec);
  if (_usageRecords.length > USAGE_MAX_RECORDS) _usageRecords.splice(0, _usageRecords.length - USAGE_MAX_RECORDS);
  _persistUsage();
  _notify();
  return rec;
}

export function getAiUsage() {
  let totalTokens = 0, totalCostUsd = 0;
  for (const r of _usageRecords) { totalTokens += r.totalTokens; totalCostUsd += r.costUsd; }
  return { records: _usageRecords.slice(), totalTokens, totalCostUsd, callCount: _usageRecords.length };
}

export function resetAiUsage() {
  _usageRecords.length = 0;
  _persistUsage();
  _notify();
}

export function subscribeAiUsage(listener) {
  _usageListeners.add(listener);
  return () => _usageListeners.delete(listener);
}

export function useAiUsage() {
  const [usage, setUsage] = useState(getAiUsage());
  useEffect(() => subscribeAiUsage(() => setUsage(getAiUsage())), []);
  return usage;
}

// Default model when values.geminiModel is not set.
//
// This is a rolling alias on purpose. Pinning a dated id is what broke things
// before: Google retires ids per-audience, so "gemini-2.5-flash" kept working
// for the project that shipped it and 404'd for every new key — "no longer
// available to new users" — invisible in the author's own testing.
// `gemini-flash-latest` gets repointed by Google at the current Flash model,
// so a retirement becomes a silent upgrade instead of a dead feature.
//
// The trade-off is that cost-per-call can move under us. That's fine here
// because usage is measured, not assumed — recordUsage() reads the real
// usageMetadata off every response, so the billing figures come from what
// actually happened, not from the price table below.
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

// Fallback list, used only until a key is present and fetchAvailableModels()
// returns the live set. Kept short and stable-only; the live list is the source
// of truth (see the AI Model row in AssumptionsPanel).
export const GEMINI_MODELS = [
  { id: "gemini-flash-latest",      label: "Gemini Flash (latest) — recommended", note: "Rolling alias — Google keeps this pointed at the current Flash model" },
  { id: "gemini-pro-latest",        label: "Gemini Pro (latest)",                 note: "Highest quality, several × the cost" },
  { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite (latest)",          note: "Cheapest, lower quality" },
  { id: "gemini-3.7-flash",         label: "Gemini 3.7 Flash",                    note: "Pinned version — will eventually be retired" },
  { id: "gemini-2.5-flash",         label: "Gemini 2.5 Flash (legacy)",           note: "Retired for new API keys — kept for existing projects only" },
];

function resolveModel(values) {
  return (values?.geminiModel || "").trim() || DEFAULT_GEMINI_MODEL;
}

// ─── Gemini helpers ───────────────────────────────────────────────────────────

/**
 * Ask Google which models this key can actually call.
 *
 * A hardcoded list is guaranteed to rot: Google retires model ids on their own
 * schedule, and the failure is a 404 at the moment a user clicks Analyse —
 * "This model models/gemini-2.5-flash is no longer available to new users".
 * Worse, the retirement is per-audience, so the id keeps working for existing
 * projects and breaks only for new keys, which makes it invisible in testing.
 *
 * Returns [] on any failure so callers fall back to the static list rather than
 * rendering an empty dropdown.
 */
export async function fetchAvailableModels(apiKey) {
  const key = (apiKey || "").trim();
  if (!key) return [];
  try {
    const res = await fetch(`${GEMINI_BASE}?key=${key}&pageSize=200`);
    if (!res.ok) return [];
    const data = await res.json();
    const ids = (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => String(m.name || "").replace(/^models\//, ""))
      .filter(id => MODEL_IS_TEXT_ANALYSIS(id));
    // "…-latest" aliases first: Google repoints them at the current model, which
    // is the whole reason this feature broke. Then stable versions, newest first.
    return ids.sort((a, b) => {
      const la = a.endsWith("-latest"), lb = b.endsWith("-latest");
      if (la !== lb) return la ? -1 : 1;
      return b.localeCompare(a, undefined, { numeric: true });
    });
  } catch { return []; }
}

/**
 * Is this id a general text model we can send an analysis prompt to?
 *
 * Filtering on the name suffix alone was wrong, and testing it against a real
 * ListModels response is what showed it: `generateContent` is also supported by
 * text-to-speech, image ("Nano Banana"), computer-use and custom-tools variants,
 * so `gemini-2.5-flash-preview-tts`, `gemini-3.1-flash-image` and
 * `gemini-2.5-computer-use-preview-10-2025` all sailed through and would have
 * been offered as analysis engines. Excluding by purpose, not by suffix shape.
 *
 * Previews are excluded too: they churn on Google's schedule and a user picking
 * one is choosing a moving target without knowing it. There are enough stable
 * options that this costs nothing.
 */
const MODEL_SPECIALIZED = /(image|tts|audio|robotics|computer-use|embedding|customtools|nano-banana|deep-research|lyria|veo|imagen)/;
export function MODEL_IS_TEXT_ANALYSIS(id) {
  return typeof id === "string"
    && id.startsWith("gemini-")
    && !MODEL_SPECIALIZED.test(id)
    && !/(preview|exp)/.test(id);
}

/** A 404/NOT_FOUND from Google means the id is gone, not that the call failed. */
function isModelGoneError(status, err) {
  const msg = String(err?.error?.message || "");
  return status === 404 || /no longer available|not found|NOT_FOUND/i.test(msg);
}

// Remembers a model that answered 404 this session, so every subsequent call
// skips it instead of paying the round-trip and failing again.
const _deadModels = new Set();

async function callGemini(apiKey, payload, model = DEFAULT_GEMINI_MODEL, fnLabel = "unknown") {
  // callGemini is the BYOK path only — the billing/proxy path uses callViaProxy.
  // No credit guards here; credits are managed server-side for proxy calls.
  //
  // Candidate order: what was asked for, then the rest of the shipped list. A
  // retired id used to surface as a raw Gemini 404 to the user, who has no way
  // to know which of the four dropdown entries still exists. Falling through
  // means one dead id degrades the model choice rather than the feature.
  const candidates = [model, ...GEMINI_MODELS.map(m => m.id)]
    .filter((id, i, a) => id && a.indexOf(id) === i && !_deadModels.has(id));
  if (candidates.length === 0) candidates.push(model);   // all dead: try anyway, surface the real error

  let lastErr = null;
  for (const id of candidates) {
    const post = body => fetch(`${GEMINI_BASE}/${id}:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let res = await post(payload);
    // gemini-flash-lite-latest answers HTTP 400 to thinkingBudget:0 (found 2026-11-12).
    if (res.status === 400 && payload.generationConfig?.thinkingConfig) {
      const { thinkingConfig, ...generationConfig } = payload.generationConfig;
      res = await post({ ...payload, generationConfig });
    }
    if (res.ok) {
      const data = await res.json();
      recordUsage(id, fnLabel, data.usageMetadata);
      return data;
    }
    const err = await res.json().catch(() => ({}));
    if (isModelGoneError(res.status, err)) {
      _deadModels.add(id);
      lastErr = new Error(
        `Gemini model "${id}" is no longer available. ` +
        `Pick a different model in Profile → Assumptions → AI Model.`
      );
      continue;                       // try the next candidate
    }
    // A real error (bad key, quota, safety block) — don't burn the fallbacks on this.
    throw new Error(err.error?.message || `Gemini HTTP ${res.status}`);
  }
  throw lastErr || new Error("No available Gemini model — check your API key in Profile → Assumptions.");
}

function fnCall(apiKey, maxTokens, systemText, userText, fnDecl, model = DEFAULT_GEMINI_MODEL, fnLabel = "unknown") {
  return callGemini(apiKey, {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    tools: [{ functionDeclarations: [fnDecl] }],
    toolConfig: { functionCallingConfig: { mode: "ANY", allowedFunctionNames: [fnDecl.name] } },
    // Disable thinking for function calls — Gemini 2.5 thinking mode emits
    // function calls as Python-style code (`print(default_api.foo(...))`) 
    // which the API rejects as MALFORMED_FUNCTION_CALL. No-op for non-thinking models.
    generationConfig: { maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } },
  }, model, fnLabel);
}

function getFnArgs(res) {
  return res.candidates?.[0]?.content?.parts?.[0]?.functionCall?.args || {};
}

function getText(res) {
  return res.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

// ─── Data quality gate ────────────────────────────────────────────────────────

export function profileIsComplete(values, mcResults) {
  if (!mcResults || !(mcResults.rate > 0)) return false;
  if (!values) return false;
  if ((values.port || 0) < 50_000) return false;
  if ((values.sp  || 0) <= 0) return false;
  const filledAccounts = (values.accounts || []).filter(a => (a.balance || 0) > 0);
  if (filledAccounts.length < 1) return false;
  return true;
}

// ─── Context builders ─────────────────────────────────────────────────────────

// values.wrPct is set when the plan has been slimmed and can no longer be recomputed.
const wrOf = (values) => values.wrPct !== undefined ? values.wrPct : initialWRpct(values);

/**
 * Answer a how-do-I question from the given Help entries (already picked by
 * retrieveHelpEntries). Same two paths as the plan chat: the billing proxy when
 * signed in, else the user's own Gemini key. No plan numbers are sent.
 */
export async function askHelp(question, history, entries, geminiApiKey, geminiModel) {
  const helpEntries = entries.map(e => ({ id: e.id, title: e.title, text: plainText(e.body).slice(0, 1500) }));
  if (BILLING_ENABLED && getStoredJWT()) {
    const result = await callViaProxy("helpchat", { values: {}, question, history, helpEntries });
    return result.text;
  }
  const apiKey = geminiApiKey?.trim();
  if (!apiKey) throw new Error("Add your Gemini API key in Profile → Assumptions, or sign in with AiRA credits, to ask Aira.");
  const contents = [
    ...(history || []).slice(-4).map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    { role: "user", parts: [{ text: question }] },
  ];
  const res = await callGemini(apiKey, {
    systemInstruction: { parts: [{ text: `${HELP_CHAT_RULES}\n\nHELP ENTRIES:\n${helpContext(entries)}` }] },
    contents,
    generationConfig: { maxOutputTokens: 400 },
  }, resolveModel({ geminiModel }), "helpchat");
  return getText(res);
}

// ─── 6. AI-Enhanced Action Plan ───────────────────────────────────────────────

// Only what planFacts reads leaves the browser: no names, no birth date, no property addresses.
const slimPlan = (v) => ({
  ...Object.fromEntries(["port", "sp", "currentAge", "retireAge", "endAge", "stateOfResidence", "filingStatus", "ssAge", "ssb", "propIncome", "mortBalance", "mortRate", "results"].map((k) => [k, v[k]])),
  wrPct: wrOf(v),
  spouse: v.spouse?.enabled ? { enabled: true, ssb: v.spouse.ssb, ssAge: v.spouse.ssAge } : null,
  accounts: (v.accounts || []).filter((a) => a.balance > 0).map((a) => ({ category: a.category, balance: a.balance })),
});
const slimMc = (mc) => (mc ? { rate: mc.rate, N: mc.N } : null);

const ownKey = (values) => {
  const key = values?.geminiApiKey?.trim();
  if (!key) throw new Error("Add a Gemini API key in Plan inputs → Settings, or buy AiRA credits.");
  return key;
};

/** AiRA's cards with an AI note on each one whose figures check out. Never adds a card. */
export async function runAIActionPlan(values, mcResults, cards = []) {
  const plan = slimPlan(values), mc = slimMc(mcResults);
  if (BILLING_ENABLED && getStoredJWT()) {
    return (await callViaProxy("actionplan", { values: plan, mcResults: mc, cards })).cards;
  }
  const facts = planFacts(plan, mc);
  const req = notesRequest(facts, cards);
  const res = await fnCall(ownKey(values), 2048, req.system, req.user, req.declaration, resolveModel(values), "annotate_cards");
  return mergeNotes(cards, getFnArgs(res), facts);
}

// ─── Live Updates ────────────────────────────────────────────────────────────

/** { cards, searchHtml }. Every card carries at least one link Google returned. */
export async function generateTimeSensitiveCards(values) {
  if (BILLING_ENABLED && getStoredJWT()) {
    const { cards = [], searchHtml = "" } = await callViaProxy("timesensitive", {
      values: { wrPct: null, currentAge: values.currentAge, retireAge: values.retireAge, stateOfResidence: values.stateOfResidence, filingStatus: values.filingStatus },
    });
    return { cards, searchHtml };
  }
  const res = await callGemini(ownKey(values), {
    contents: [{ role: "user", parts: [{ text: livePrompt(values) }] }],
    tools:    [{ google_search: {} }],
    generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } },
  }, resolveModel(values), "time_sensitive");
  return parseLiveCards(res.candidates?.[0]);
}

// ─── Your Plan in Plain English: AI wording ──────────────────────────────────

/** Raw AI wording with {{blanks}}. The caller must pass it through checkWording. */
export async function generatePlanWording(values, findings) {
  if (BILLING_ENABLED && getStoredJWT()) {
    return (await callViaProxy("planwording", { values: { wrPct: null }, findings })).text;
  }
  return getText(await callGemini(ownKey(values), {
    contents: [{ role: "user", parts: [{ text: wordingPrompt(findings) }] }],
    generationConfig: { maxOutputTokens: 800 },
  }, resolveModel(values), "plan_wording"));
}

// ─── Retirement Date Solver ──────────────────────────────────────────────────

/**
 * Pure deterministic solver — no API call needed.
 * Projects the accumulation path at three return scenarios and finds the age
 * at which the portfolio crosses the target value.
 *
 * @param {object} values  ProfileWizard values (uses port, contrib, currentAge, earlyRetireTarget)
 * @returns {{ target, currentPort, results: [{ label, rate, crossoverAge, portAtCrossover }] }}
 */
export function solveRetirementDate(values) {
  const currentAge  = values.currentAge  || 56;
  const currentPort = values.port        || 0;
  const annualContrib = values.contrib   || 0;
  const target = values.earlyRetireTarget || values.portfolioGoal || 3_500_000;
  const MAX_AGE = 80;

  const scenarios = [
    { label: "Conservative", rate: 0.06 },
    { label: "Expected",     rate: 0.075 },
    { label: "Strong",       rate: 0.09 },
  ];

  const results = scenarios.map(({ label, rate }) => {
    let port = currentPort;
    for (let age = currentAge; age <= MAX_AGE; age++) {
      if (port >= target) return { label, rate, crossoverAge: age, portAtCrossover: Math.round(port) };
      port = port * (1 + rate) + annualContrib;
    }
    return { label, rate, crossoverAge: null, portAtCrossover: Math.round(port) };
  });

  return { target, currentPort, currentAge, results };
}

function formatTokens(n) {
  return n.toLocaleString();
}

function formatCost(usd) {
  if (usd < 0.01)  return `<$0.01`;
  if (usd < 1)     return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

export function AiUsageBadge({ style }) {
  const usage = useAiUsage();
  if (usage.callCount === 0) return null;
  return (
    <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", display: "flex", alignItems: "center", gap: 8, ...style }}>
      <span>Session: {usage.callCount} call{usage.callCount === 1 ? "" : "s"} · {formatTokens(usage.totalTokens)} tokens · ~{formatCost(usage.totalCostUsd)}</span>
      <button
        onClick={resetAiUsage}
        style={{ background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)", borderRadius: 4, padding: "1px 6px", fontSize: "var(--fs-small)", cursor: "pointer" }}
      >reset</button>
    </div>
  );
}

/** Shown wherever AI-written text appears. */
export function AiOutputNotice() {
  return (
    <div style={{
      marginTop: 10, fontSize: "var(--fs-small)", lineHeight: 1.55, color: "var(--text-muted)",
      background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.22)",
      borderRadius: 6, padding: "7px 10px",
    }}>
      <strong style={{ color: "var(--accent-gold)" }}>AI-generated — not financial advice.</strong>{" "}
      Produced by a language model from the figures you entered. It can be wrong or
      incomplete, cannot see your full circumstances, and is not a recommendation to
      buy, sell, hold, convert, or withdraw. Verify anything you plan to act on with a
      licensed financial, tax, or legal professional.
    </div>
  );
}
