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
import { plainText, helpContext, HELP_CHAT_RULES } from "../helpChat.js";
import { ASK_MODEL, choosePayload, explainPayload, readChoice } from "../ask/askPlan.js";
import { initialWRpct } from "../engine/initialWR.js";
import { PROVIDERS, providerOf, modelFor, callOpenAI, openRouterModels } from "./providers.js";
import { getStoredJWT, fetchCreditBalance, syncCreditBalance } from "../billing/credits.js";
/**
 * Shared persona for every Gemini call.
 *
 * Used to open with "You are Aira, a fiduciary retirement planning AI."
 * Fiduciary is a legal term for a duty of loyalty and care this product
 * doesn't have and isn't licensed to claim — putting it in the system prompt
 * of a paid feature undercuts every disclaimer elsewhere in the app, and
 * nudges the model to phrase output as advice instead of analysis.
 *
 * Duplicated verbatim in functions/api/analyze.js because the browser bundle
 * and the Cloudflare Function can't share a module. aiPersona.test.js checks
 * the two copies stay byte-identical and that neither brings the word back.
 */

const AIRA_PERSONA = "You are Aira, a retirement planning assistant. You explain a plan the user has already modelled themselves. This is educational information about their own figures — NOT personalised financial, investment, tax, or legal advice, and never a recommendation to buy, sell, or hold any security. Present findings as observations and trade-offs to raise with a licensed professional, not as instructions to act on. Be honest about uncertainty and about what the model cannot see.";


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
    // The server can't compute the withdrawal rate, so every plan goes up with it. The user's own AI key never does.
    body:    JSON.stringify({ type, ...data, ...(data.values && { values: { wrPct: wrOf(data.values), ...data.values, geminiApiKey: undefined } }) }),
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
  "gemini-flash-latest":      { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-pro-latest":        { inputPerM: 1.25,  outputPerM: 10.00 },
  "gemini-flash-lite-latest": { inputPerM: 0.10,  outputPerM: 0.40  },
  "gemini-3.7-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.6-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.5-flash":         { inputPerM: 0.30,  outputPerM: 2.50  },
  "gemini-3.5-flash-lite":    { inputPerM: 0.10,  outputPerM: 0.40  },
  "gemini-3.1-flash-lite":    { inputPerM: 0.10,  outputPerM: 0.40  },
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

function recordUsage(model, fnLabel, usage, knownCost) {
  if (!usage) return null;
  const promptTokens   = usage.promptTokenCount      || 0;
  const outputTokens   = usage.candidatesTokenCount  || 0;
  const thoughtsTokens = usage.thoughtsTokenCount    || 0;
  // Thinking tokens bill at the output rate.
  const billableOutput = outputTokens + thoughtsTokens;
  const totalTokens    = usage.totalTokenCount || (promptTokens + billableOutput);
  const costUsd        = knownCost ?? calcCost(model, promptTokens, billableOutput);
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

/** Dropdown entries for whichever provider the key belongs to. Empty until a recognized key is entered. */
export async function fetchModelOptions(apiKey) {
  const provider = providerOf(apiKey);
  if (!provider) return [];
  if (provider === "google") return (await fetchAvailableModels(apiKey)).map((id) => ({ id, label: GEMINI_MODELS.find((m) => m.id === id)?.label || id }));
  const own = PROVIDERS[provider].models;
  const live = provider === "openrouter" ? await openRouterModels().catch(() => []) : [];
  return [...own, ...live.filter((m) => m.id !== own[0].id)];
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
const _noThinkingBudget = new Set();   // models that answered HTTP 400 to thinkingBudget: 0

async function callGemini(apiKey, payload, model = DEFAULT_GEMINI_MODEL, fnLabel = "unknown") {
  // callGemini is the BYOK path only — the billing/proxy path uses callViaProxy.
  // No credit guards here; credits are managed server-side for proxy calls.
  const provider = providerOf(apiKey);
  if (!provider) throw new Error("AiRA doesn't recognize that key. It works with Google Gemini, OpenRouter and DeepSeek keys.");
  if (provider !== "google") {
    const id = modelFor(provider, model);
    const { data, costUsd } = await callOpenAI(provider, apiKey, payload, id);
    recordUsage(id, fnLabel, data.usageMetadata, costUsd);
    return data;
  }
  model = modelFor("google", model, DEFAULT_GEMINI_MODEL);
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
    // gemini-flash-lite-latest answers HTTP 400 to thinkingBudget:0 (found 2026-11-12).
    // Ask each model once, then leave the setting out for the rest of the visit.
    const plain = { ...payload, generationConfig: { ...payload.generationConfig, thinkingConfig: undefined } };
    const hasBudget = !!payload.generationConfig?.thinkingConfig;
    let res = await post(_noThinkingBudget.has(id) ? plain : payload);
    if (res.status === 400 && hasBudget && !_noThinkingBudget.has(id)) {
      res = await post(plain);
      if (res.ok) _noThinkingBudget.add(id);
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
const fmtWR = (values, digits = 1) => wrOf(values)?.toFixed(digits) ?? "N/A";

function ctxHealth(values, mcResults) {
  const swr = fmtWR(values);
  return [
    `MC success: ${mcResults ? (mcResults.rate * 100).toFixed(1) : "N/A"}% | SWR: ${swr}%`,
    `Portfolio: $${(values.port || 0).toLocaleString()} | Spending: $${(values.sp || 0).toLocaleString()}/yr`,
    `State: ${values.stateOfResidence || "unknown"} | Age: ${values.currentAge} | Retire: ${values.retireAge}`,
  ].join("\n");
}

function ctxNarrative(values, mcResults) {
  const swr = fmtWR(values, 2);
  const accts = (values.accounts || []).filter(a => a.balance > 0)
    .map(a => `${a.name} (${a.category}): $${a.balance.toLocaleString()}`).join(", ");
  return [
    `Age: ${values.currentAge} | Retire: ${values.retireAge} | End: ${values.endAge}`,
    `Portfolio: $${(values.port || 0).toLocaleString()} | SWR: ${swr}%`,
    `Spending: $${(values.sp || 0).toLocaleString()}/yr | SS: $${(values.ssb || 0).toLocaleString()}/yr at ${values.ssAge}`,
    `State: ${values.stateOfResidence || "unknown"} | Filing: ${values.filingStatus || "mfj"}`,
    accts ? `Accounts: ${accts}` : null,
    mcResults ? `MC success: ${(mcResults.rate * 100).toFixed(1)}% over ${mcResults.N} paths` : null,
    mcResults ? `Terminal p10/p50/p90: $${Math.round(mcResults.term.p10).toLocaleString()} / $${Math.round(mcResults.term.p50).toLocaleString()} / $${Math.round(mcResults.term.p90).toLocaleString()}` : null,
  ].filter(Boolean).join("\n");
}

function ctxRoth(values) {
  const accts = (values.accounts || []).filter(a => a.balance > 0);
  const preTax = accts.filter(a => a.category === "pretax").reduce((s, a) => s + a.balance, 0);
  const roth   = accts.filter(a => a.category === "roth").reduce((s, a) => s + a.balance, 0);
  const preTaxPct = values.port > 0 ? ((preTax / values.port) * 100).toFixed(0) : "0";
  const rothPct   = values.port > 0 ? ((roth   / values.port) * 100).toFixed(0) : "0";
  return [
    `Age: ${values.currentAge} | Retire: ${values.retireAge} | State: ${values.stateOfResidence || "unknown"}`,
    `Pre-tax: ${preTaxPct}% ($${preTax.toLocaleString()}) | Roth: ${rothPct}% ($${roth.toLocaleString()})`,
    `Filing: ${values.filingStatus || "mfj"} | FAFSA ends: ${values.fafsaEndYear || "N/A"}`,
  ].join("\n");
}

function ctxWithdrawal(values, mcResults) {
  const swr = fmtWR(values);
  return [
    `SWR: ${swr}% | MC success: ${mcResults ? (mcResults.rate * 100).toFixed(1) : "N/A"}%`,
    `Portfolio: $${(values.port || 0).toLocaleString()} | Spending: $${(values.sp || 0).toLocaleString()}/yr`,
    `Current strategy: ${values.withdrawalStrategy || "gk"}`,
  ].join("\n");
}

function ctxActionPlan(values, mcResults, cards) {
  const swr = fmtWR(values);
  const accts = (values.accounts || []).filter(a => a.balance > 0);
  const preTax = accts.filter(a => a.category === "pretax").reduce((s, a) => s + a.balance, 0);
  const roth   = accts.filter(a => a.category === "roth").reduce((s, a) => s + a.balance, 0);
  const preTaxPct = values.port > 0 ? ((preTax / values.port) * 100).toFixed(0) : "0";
  const rothPct   = values.port > 0 ? ((roth   / values.port) * 100).toFixed(0) : "0";
  const triggeredIds = cards.map(c => c.id).join(", ");
  return [
    `SWR: ${swr}% | MC Success: ${mcResults ? (mcResults.rate * 100).toFixed(1) : "N/A"}%`,
    `Portfolio: $${(values.port || 0).toLocaleString()} | Pre-tax: ${preTaxPct}% | Roth: ${rothPct}%`,
    `Age: ${values.currentAge} → Retire: ${values.retireAge} | State: ${values.stateOfResidence || "unknown"}`,
    `Triggered rules: [${triggeredIds}]`,
  ].join("\n");
}

// ─── Rules-based fallbacks ────────────────────────────────────────────────────

function healthFallback(values, mcResults) {
  const rate  = mcResults?.rate ?? 0;
  const score = Math.round(rate * 100);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  const flags = [];
  if (rate < 0.80)                                    flags.push("Success rate below 80% — plan needs restructuring.");
  if (wrOf(values) > 5)                               flags.push("Withdrawal rate exceeds 5% — consider reducing spending.");
  if ((values.ssAge || 67) < 67)                      flags.push("Early SS claim — consider delaying to 67–70 for a higher benefit.");
  if (["CA","NJ"].includes(values.stateOfResidence))  flags.push(`${values.stateOfResidence} has high income tax — consider domicile planning.`);
  return { score, grade, summary: `Rules-based score (AI unavailable). ${(rate * 100).toFixed(1)}% MC success rate.`, flags };
}

// ─── 1. Retirement Health Score ───────────────────────────────────────────────

export async function analyzeRetirementHealth(values, mcResults) {
  if (BILLING_ENABLED && getStoredJWT()) {
    try { return await callViaProxy("health", { values, mcResults }); }
    catch { return healthFallback(values, mcResults); }
  }
  const apiKey = values.geminiApiKey?.trim();
  if (!apiKey) return healthFallback(values, mcResults);
  try {
    const res = await fnCall(apiKey, 512,
      "You are Aira. Score this retirement plan 0–100 and list 2–4 specific risk flags.",
      ctxHealth(values, mcResults),
      {
        name: "health_score",
        description: "Score a retirement plan",
        parameters: {
          type: "object",
          properties: {
            score:   { type: "number" },
            grade:   { type: "string", enum: ["A","B","C","D","F"] },
            summary: { type: "string" },
            flags:   { type: "array", items: { type: "string" } },
          },
          required: ["score","grade","summary","flags"],
        },
      },
      resolveModel(values),
      "health_score"
    );
    return getFnArgs(res);
  } catch {
    return healthFallback(values, mcResults);
  }
}

// ─── 2. Narrative Summary ─────────────────────────────────────────────────────

export async function generateNarrativeSummary(values, mcResults) {
  if (BILLING_ENABLED && getStoredJWT()) {
    const rate = mcResults?.rate ?? 0;
    const fallback = `**Aira Narrative (unavailable)**\n\n${(rate * 100).toFixed(1)}% success rate.`;
    try {
      const result = await callViaProxy("narrative", { values, mcResults });
      return result.text;
    } catch { return fallback; }
  }
  const apiKey = values.geminiApiKey?.trim();
  const rate   = mcResults?.rate ?? 0;
  const fallback = `**Aira Narrative (AI unavailable)**\n\nYour plan shows a **${(rate * 100).toFixed(1)}% success rate** across ${mcResults?.N?.toLocaleString() ?? "N/A"} simulations to age ${values.endAge || 90}.\n\n**Portfolio:** $${(values.port || 0).toLocaleString()} · **Spending:** $${(values.sp || 0).toLocaleString()}/yr · **State:** ${values.stateOfResidence || "unknown"}\n\n_Add your AI key in Profile → Assumptions to receive a personalized AI narrative._`;
  if (!apiKey) return fallback;
  try {
    const res = await callGemini(apiKey, {
      systemInstruction: { parts: [{ text: "You are Aira. Write a 3–5 paragraph retirement narrative in plain English with markdown headers: Overview | Strengths | Risks | Recommended Actions. No legal advice." }] },
      contents: [{ role: "user", parts: [{ text: ctxNarrative(values, mcResults) }] }],
      generationConfig: { maxOutputTokens: 1024 },
    }, resolveModel(values), "narrative");
    return getText(res);
  } catch {
    return fallback;
  }
}

// ─── 3. Withdrawal Strategy Optimization ─────────────────────────────────────

export async function suggestWithdrawalOptimization(values, mcResults) {
  const current = values.withdrawalStrategy || "gk";
  if (BILLING_ENABLED && getStoredJWT()) {
    try { return await callViaProxy("withdrawal", { values, mcResults }); }
    catch { return { recommended: current, reason: "AI unavailable.", projectedRateImprovement: "N/A" }; }
  }
  const apiKey  = values.geminiApiKey?.trim();
  if (!apiKey) return { recommended: current, reason: "AI unavailable — add your AI key in Profile.", projectedRateImprovement: "N/A" };
  // Needs to stay the set the app can actually run (engine/withdrawalStrategies.js
  // LIVE_STRATEGIES) — a model told about a retired strategy would recommend
  // one the picker no longer offers. "smart" is left out on purpose: it's the
  // tax-optimal sourcing hybrid, not a peer spending rule to compare here.
  const strategies = ["gk","bengen","fixed","ninety_five_rule","vpw"];
  try {
    const res = await fnCall(apiKey, 256,
      `You are Aira. Pick the best withdrawal strategy. Available: ${strategies.join(", ")}.`,
      ctxWithdrawal(values, mcResults),
      {
        name: "withdrawal_rec",
        description: "Recommend a withdrawal strategy",
        parameters: {
          type: "object",
          properties: {
            recommended:              { type: "string", enum: strategies },
            reason:                   { type: "string" },
            projectedRateImprovement: { type: "string" },
          },
          required: ["recommended","reason","projectedRateImprovement"],
        },
      },
      resolveModel(values),
      "withdrawal_rec"
    );
    return getFnArgs(res);
  } catch {
    return { recommended: current, reason: `AI unavailable — keeping current strategy "${current}".`, projectedRateImprovement: "N/A" };
  }
}

// ─── 4. Roth Conversion Strategy ─────────────────────────────────────────────

export async function evaluateRothStrategy(values) {
  if (BILLING_ENABLED && getStoredJWT()) {
    try { return await callViaProxy("roth", { values }); }
    catch { /* fall through to rules fallback */ }
  }
  const apiKey = values.geminiApiKey?.trim();
  const accounts  = values.accounts || [];
  const preTax    = accounts.filter(a => a.category === "pretax").reduce((s, a) => s + (a.balance || 0), 0);
  const preTaxPct = values.port > 0 ? (preTax / values.port) * 100 : 0;
  const fallback = {
    assessment: preTaxPct > 70
      ? "Pre-tax heavy — Roth conversions strongly recommended before RMD age."
      : "Balanced allocation — moderate Roth conversion may still reduce lifetime taxes.",
    conversionAdvice: "Add your AI key in Profile for a personalised analysis of these figures.",
    suggestedAnnualAmount: 0,
  };
  if (!apiKey) return fallback;
  try {
    const res = await fnCall(apiKey, 512,
      `${AIRA_PERSONA} Evaluate Roth conversion strategy. Consider IRMAA tiers, SECURE 2.0 RMD ages, bracket management.`,
      ctxRoth(values),
      {
        name: "roth_strategy",
        description: "Evaluate Roth conversion strategy",
        parameters: {
          type: "object",
          properties: {
            assessment:            { type: "string" },
            conversionAdvice:      { type: "string" },
            suggestedAnnualAmount: { type: "number" },
          },
          required: ["assessment","conversionAdvice","suggestedAnnualAmount"],
        },
      },
      resolveModel(values),
      "roth_strategy"
    );
    return getFnArgs(res);
  } catch {
    return fallback;
  }
}

// ─── 5. Conversational Chat Response ─────────────────────────────────────────

export async function generateChatResponse(values, mcResults, question, history = []) {
  if (BILLING_ENABLED && getStoredJWT()) {
    try {
      const result = await callViaProxy("chat", { values, mcResults, question, history });
      return result.text;
    } catch (e) {
      return `**Aira:** ${e.message}`;
    }
  }
  const apiKey = values.geminiApiKey?.trim();
  if (!apiKey) {
    return `**Aira:** You asked: _"${question}"_\n\nAI is currently unavailable. Add your AI key in Profile → Assumptions to enable Aira chat.\n\nPlan snapshot: ${(mcResults?.rate * 100 || 0).toFixed(1)}% success · $${(values.port || 0).toLocaleString()} portfolio.`;
  }
  try {
    const contents = [
      ...(history || []).map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      { role: "user", parts: [{ text: question }] },
    ];
    const res = await callGemini(apiKey, {
      systemInstruction: { parts: [{ text: `${AIRA_PERSONA} Answer questions about this plan. Be concise and honest about uncertainty. No legal advice.\n\nPLAN:\n${ctxNarrative(values, mcResults)}` }] },
      contents,
      generationConfig: { maxOutputTokens: 768 },
    }, resolveModel(values), "chat");
    return getText(res);
  } catch (e) {
    return `**Aira:** AI error — ${e.message}`;
  }
}

// ─── 5b. Help Chat (grounded on Help entries only) ──────────────────────────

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
  if (!apiKey) throw new Error("Add your AI key in Profile → Assumptions, or sign in with AiRA credits, to ask Aira.");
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

// ─── Ask Your Plan (own key only, no credits) ───────────────────────

// Google uses the cheap model picked for this job. Other providers use the model chosen in Settings.
const askModel = ({ geminiApiKey, geminiModel }) => (providerOf(geminiApiKey) === "google" ? ASK_MODEL : geminiModel);

/** { name, args }: which of AiRA's runs answers the question. */
export const chooseRun = async (aiKey, question, plan, turns) =>
  readChoice(await callGemini(aiKey.geminiApiKey.trim(), choosePayload(question, plan, turns), askModel(aiKey), "ask_choose"));

/** AI wording of a finished result. The caller must pass it through checkExplanation. */
export const explainRun = async (aiKey, question, result) =>
  getText(await callGemini(aiKey.geminiApiKey.trim(), explainPayload(question, result), askModel(aiKey), "ask_explain"));

// ─── 6. AI-Enhanced Action Plan ───────────────────────────────────────────────

export async function runAIActionPlan(values, mcResults, cards = []) {
  const slimValues = {
    wrPct:              initialWRpct(values),
    port:               values.port,
    sp:                 values.sp,
    currentAge:         values.currentAge,
    retireAge:          values.retireAge,
    stateOfResidence:   values.stateOfResidence,
    filingStatus:       values.filingStatus,
    ssAge:              values.ssAge,
    withdrawalStrategy: values.withdrawalStrategy,
    fafsaEndYear:       values.fafsaEndYear,
    accounts: (values.accounts || []).filter(a => (a.balance || 0) > 0).map(a => ({
      category: a.category,
      balance:  a.balance,
    })),
  };

  if (BILLING_ENABLED && getStoredJWT()) {
    const result = await callViaProxy("actionplan", { values: slimValues, mcResults, cards });
    return result.cards;
  }

  const apiKey = values.geminiApiKey?.trim();
  if (!apiKey) throw new Error("No AI key — add it in Profile → Assumptions");

  const ctx      = ctxActionPlan(slimValues, mcResults, cards);
  const cardList = cards.map(c => `[${c.id}] ${c.priority.toUpperCase()} | ${c.category}: ${c.action}`).join("\n");

  const res = await fnCall(apiKey, 1024,
    `${AIRA_PERSONA} Be specific, concise, and quantitative.`,
    `Profile:\n${ctx}\n\nExisting cards:\n${cardList}\n\nFor each card, add a specific 1-2 sentence aiNote with numbers from the profile. Then add up to 2 net-new cards the rules engine missed (e.g. IRMAA cliff, SS bridge gap, specific bracket math). Skip new cards if none apply.`,
    {
      name: "annotate_cards",
      description: "Annotate existing action cards and add new ones",
      parameters: {
        type: "object",
        properties: {
          annotated: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id:     { type: "string" },
                aiNote: { type: "string", description: "1–2 sentence specific insight for this card" },
              },
              required: ["id","aiNote"],
            },
          },
          new_cards: {
            type: "array",
            items: {
              type: "object",
              properties: {
                priority: { type: "string", enum: ["red","yellow","green"] },
                category: { type: "string" },
                action:   { type: "string" },
                reason:   { type: "string" },
                deadline: { type: "string" },
                aiNote:   { type: "string" },
              },
              required: ["priority","category","action","reason","deadline","aiNote"],
            },
          },
        },
        required: ["annotated","new_cards"],
      },
    },
    resolveModel(values),
    "annotate_cards"
  );

  console.log("[AI] Gemini raw response:", res);
  const toolInput = getFnArgs(res);
  console.log("[AI] Parsed toolInput:", toolInput);
  const noteMap   = Object.fromEntries((toolInput.annotated || []).map(a => [a.id, a.aiNote]));
  const newCards  = (toolInput.new_cards || []).slice(0, 2);

  const merged = [
    ...cards.map(c => ({ ...c, aiChecked: true, aiNote: noteMap[c.id] || null })),
    ...newCards.map(c => ({ ...c, id: `ai-${c.category.toLowerCase().replace(/\s+/g, "-")}`, aiGenerated: true, aiChecked: true })),
  ];
  merged.sort((a, b) => ({ red: 0, yellow: 1, green: 2 }[a.priority] - { red: 0, yellow: 1, green: 2 }[b.priority]));
  return merged;
}

// ─── 7. Retirement Date Solver ────────────────────────────────────────────────
// ─── 8. Live Internet Search Cards ───────────────────────────────────────────

function getSearchTopics(values) {
  const age       = values.currentAge || 56;
  const retireAge = values.retireAge  || 65;
  const state     = values.stateOfResidence;
  const hasSS     = (values.ssb || 0) > 0 || age > 50;
  const hasPreTax = (values.accounts || []).some(a => a.category === "pretax" && (a.balance || 0) > 0);
  const topics    = [];

  // Always relevant
  topics.push("IRS 401k IRA HSA contribution limits catch-up amounts 2026");
  topics.push("IRS federal income tax brackets standard deduction 2026 married filing jointly single");
  topics.push("long-term capital gains tax rates income thresholds 2026");
  topics.push("SECURE 2.0 Act provisions effective 2025 2026 key retirement account changes");
  topics.push("current US CPI inflation rate Federal Reserve interest rate decision 2026");
  topics.push("10-year Treasury yield I-Bond composite rate 2026");
  topics.push("safe withdrawal rate 4 percent rule latest research 2025 2026 update");

  if (hasSS) {
    topics.push("Social Security COLA 2026 cost-of-living adjustment benefit increase announcement");
    topics.push("Social Security trust fund solvency depletion date projection benefit cut risk 2026");
    topics.push("Social Security earnings test exempt amount limit 2026 working while collecting");
  }

  if (age >= 58 || retireAge <= 67) {
    topics.push("Medicare Part B standard premium 2026 IRMAA income surcharge thresholds brackets");
    topics.push("Medicare Advantage vs original Medicare cost comparison 2026 trends");
  }

  if (hasPreTax && (age >= 68 || retireAge >= 70)) {
    topics.push("required minimum distribution RMD age 73 rules calculation tables 2026 SECURE 2.0");
  }

  if (age >= 65) {
    topics.push("qualified charitable distribution QCD annual limit 2026 IRA direct to charity rules");
  }

  if (age >= 55) {
    topics.push("long-term care nursing home assisted living average cost 2026 national");
  }

  topics.push("Roth IRA conversion strategy 2026 tax bracket optimization IRMAA");
  topics.push("Social Security reform proposals benefit cut risk 2026 Congress");

  if (state) {
    topics.push(`${state} state income tax retirement income IRA 401k pension Social Security exemption 2026`);
    topics.push(`${state} property tax exemption senior retiree homestead credit 2026`);
    topics.push(`${state} estate inheritance tax exemption threshold 2026`);
  }

  return topics;
}

export async function generateTimeSensitiveCards(values, mcResults) {
  if (BILLING_ENABLED && getStoredJWT()) {
    try {
      const result = await callViaProxy("timesensitive", { values, mcResults });
      return result.cards || [];
    } catch (e) { throw e; }
  }

  const apiKey = values?.geminiApiKey?.trim();
  if (!apiKey) throw new Error("Gemini API key required — add it in Profile → Assumptions");

  const topics  = getSearchTopics(values);
  const model   = resolveModel(values);

  const profileCtx = [
    `Age: ${values.currentAge} | Retire: ${values.retireAge} | State: ${values.stateOfResidence || "unknown"}`,
    `Portfolio: $${(values.port || 0).toLocaleString()} | Spending: $${(values.sp || 0).toLocaleString()}/yr`,
    `Filing: ${values.filingStatus || "mfj"} | SS: $${(values.ssb || 0).toLocaleString()}/yr at ${values.ssAge}`,
    `MC success: ${mcResults ? (mcResults.rate * 100).toFixed(1) : "N/A"}%`,
    `Pre-tax: $${Math.round((values.accounts||[]).filter(a=>a.category==="pretax").reduce((s,a)=>s+(a.balance||0),0)).toLocaleString()} | Roth: $${Math.round((values.accounts||[]).filter(a=>a.category==="roth").reduce((s,a)=>s+(a.balance||0),0)).toLocaleString()}`,
  ].join("\n");

  const prompt = `${AIRA_PERSONA}\n\nUSER PROFILE:\n${profileCtx}\n\nUse Google Search to find CURRENT information on these topics. Only create a card when you find specific, current numbers or thresholds directly actionable for this user.\n\nSEARCH TOPICS:\n${topics.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nReturn ONLY a valid JSON array between <cards> and </cards> tags. Each object:\n{\n  "priority": "red|yellow|green",\n  "category": "short category name",\n  "action": "specific action sentence tailored to this user",\n  "reason": "why this matters given their numbers",\n  "deadline": "when to act",\n  "aiNote": "key current number or threshold found (dollar amount, percentage, date)",\n  "source": "website or publication name"\n}\n\nRules:\n- Only include cards with real current numbers you found via search\n- Skip topics where you only have general/training knowledge\n- Set priority by financial impact urgency for this user\n- Maximum 12 cards\n\n<cards>\n</cards>`;

  const res = await callGemini(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    tools:    [{ google_search: {} }],
    generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingBudget: 0 } },
  }, model, "time_sensitive");

  const text  = res.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
  const tagged = text.match(/<cards>([\s\S]*?)<\/cards>/);
  const raw    = tagged?.[1]?.trim() ?? text.match(/\[\s*\{[\s\S]*?\}\s*\]/)?.[0];
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return (Array.isArray(parsed) ? parsed : []).map((c, i) => ({
      ...c,
      id:           `live-${i}-${Date.now()}`,
      isLiveData:   true,
      aiGenerated:  true,
    }));
  } catch { return []; }
}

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

/**
 * AI-enhanced retirement date analysis. Falls back to a deterministic narrative when
 * no Gemini key is present or the API call fails.
 *
 * @param {object} values     ProfileWizard values
 * @param {object} mcResults  runMC() output
 * @returns {{ solver, narrative }} solver = solveRetirementDate output, narrative = string
 */
export async function analyzeRetirementDate(values, mcResults) {
  const solver = solveRetirementDate(values);
  const apiKey = values?.geminiApiKey?.trim();
  try {
    if (!apiKey) throw new Error("no api key");
    const scenarioLines = solver.results.map(r =>
      `- ${r.label} (${(r.rate * 100).toFixed(1)}%): reaches ${fmtDollar(solver.target)} ${r.crossoverAge != null ? `at age ${r.crossoverAge}` : "beyond age 80"}`
    ).join("\n");
    const userText = [
      `Target portfolio: ${fmtDollar(solver.target)}`,
      `Current portfolio: ${fmtDollar(solver.currentPort)} at age ${solver.currentAge}`,
      `Planned retirement age: ${values.retireAge || 60}`,
      `MC success rate: ${mcResults ? (mcResults.rate * 100).toFixed(1) : "N/A"}%`,
      ``,
      `Solver results across three return scenarios:`,
      scenarioLines,
    ].join("\n");
    const res = await callGemini(apiKey, {
      systemInstruction: { parts: [{ text: "You are Aira. Write a 2-3 paragraph plain-English narrative about when this person reaches their portfolio target. Quote specific ages and dollar amounts from the solver. Mention the gap between expected and conservative paths. No legal or tax advice." }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: { maxOutputTokens: 512 },
    }, resolveModel(values), "retirement_date");
    return { solver, narrative: getText(res) };
  } catch {
    const { target, currentPort, currentAge, results } = solver;
    const expected = results.find(r => r.label === "Expected");
    const conservative = results.find(r => r.label === "Conservative");
    const fmt = (n) => n != null ? `age ${n}` : "beyond age 80";

    const narrative = [
      `**Retirement Date Solver** — Target: ${fmtDollar(target)}`,
      ``,
      `Current portfolio: ${fmtDollar(currentPort)} at age ${currentAge}.`,
      ``,
      `| Scenario | Reaches ${fmtDollar(target)} |`,
      `|---|---|`,
      ...results.map(r => `| ${r.label} (${(r.rate * 100).toFixed(1)}%) | ${fmt(r.crossoverAge)} |`),
      ``,
      expected?.crossoverAge != null
        ? `At expected returns your portfolio crosses ${fmtDollar(target)} at **${fmt(expected.crossoverAge)}** — ${expected.crossoverAge <= (values.retireAge || 60) ? "on track for your planned retirement." : `${expected.crossoverAge - (values.retireAge || 60)} years after your planned retirement date.`}`
        : `Portfolio does not reach target before age 80 at expected returns — review contributions or target.`,
      ``,
      conservative?.crossoverAge != null && conservative.crossoverAge <= (values.retireAge || 60)
        ? `Even the conservative path hits the target by your planned retirement age — strong position.`
        : `The conservative path reaches target at ${fmt(conservative?.crossoverAge)} — consider this your planning floor.`,
    ].join("\n");

    return { solver, narrative };
  }
}

// ─── AIAnalysisPanel Component ────────────────────────────────────────────────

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

export function AIAnalysisPanel({ values, mcResults }) {
  const [health,  setHealth]  = useState(null);
  const [narr,    setNarr]    = useState("");
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);

  const runAnalysis = useCallback(async () => {
    if (!values || !mcResults) return;
    setLoading(true);
    setError(null);
    try {
      const [h, n] = await Promise.all([
        analyzeRetirementHealth(values, mcResults),
        generateNarrativeSummary(values, mcResults),
      ]);
      setHealth(h);
      setNarr(n);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [values, mcResults]);

  const gradeColor = { A: "var(--positive)", B: "var(--positive)", C: "var(--accent-gold)", D: "var(--accent-gold)", F: "var(--negative)" };

  const panelStyle = {
    padding: "1rem",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    background: "rgba(255,255,255,0.02)",
  };

  return (
    <div style={panelStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--accent-teal)" }}>
          Aira AI Analysis
        </div>
        <button
          onClick={runAnalysis}
          disabled={loading}
          style={{ background: "var(--accent-teal)", border: "none", color: "var(--text-primary)", borderRadius: 6, padding: "4px 14px", fontSize: "var(--fs-label)", cursor: loading ? "wait" : "pointer" }}
        >
          {loading ? "Analyzing…" : health ? "Re-analyze" : "Analyze Plan"}
        </button>
      </div>

      {error && (
        <div style={{ color: "var(--negative)", fontSize: "var(--fs-label)", marginBottom: 8 }}>
          Error: {error}
        </div>
      )}

      {health && (<>
        <div style={{ marginBottom: 12 }}>
          <span style={{ fontSize: "var(--fs-display)", fontWeight: 700, color: gradeColor[health.grade] || "var(--text-primary)" }}>
            {health.grade}
          </span>
          <span style={{ fontSize: "var(--fs-body)", color: "var(--text-muted)", marginLeft: 8 }}>
            {health.score}/100
          </span>
          <p style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", margin: "6px 0 8px" }}>{health.summary}</p>
          {health.flags?.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {health.flags.map((f, i) => (
                <li key={i} style={{ fontSize: "var(--fs-label)", color: "var(--accent-gold)", marginBottom: 3 }}>{f}</li>
              ))}
            </ul>
          )}
        </div>
        <AiOutputNotice />
      </>)}

      {narr && (
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-muted)", whiteSpace: "pre-wrap", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 10 }}>
          {narr}
        </div>
      )}

      {mcResults && (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", margin: "8px 0 0" }}>
          MC engine: {(mcResults.rate * 100).toFixed(1)}% success · ${Math.round(mcResults.term.p50).toLocaleString()} median terminal
        </p>
      )}

      <AiUsageBadge style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.06)" }} />
    </div>
  );
}

// ─── AiraAITab — full AI workspace ───────────────────────────────────────────
//
// Hosts all 6 AI features in one place. Each section is independent — load on
// demand, no auto-run. Wired into App.jsx as a top-level tab.
//
// Props:
//   values      — assumptions / params object (geminiApiKey, accounts, etc.)
//   mcResults   — runMC() output
//   onApplyWithdrawal(strategy) — optional callback to write recommended
//     withdrawal strategy back to App.jsx state

const sectionStyle = {
  padding: "14px 16px",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 10,
  background: "rgba(255,255,255,0.02)",
  marginBottom: 12,
};

const sectionHeaderStyle = {
  fontSize: "var(--fs-body)",
  fontWeight: 700,
  color: "var(--text-primary)",
  marginBottom: 10,
};

const aiButtonStyle = (disabled) => ({
  background: disabled ? "rgba(255,255,255,0.05)" : "var(--accent)",
  border: "none",
  color: disabled ? "var(--text-faint)" : "var(--bg-base)",
  borderRadius: 6,
  padding: "5px 14px",
  fontSize: "var(--fs-label)",
  fontWeight: 700,
  cursor: disabled ? "not-allowed" : "pointer",
});

function HealthAndNarrativeSection({ values, mcResults }) {
  const [health, setHealth] = useState(null);
  const [narr, setNarr] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const gradeColor = { A: "var(--positive)", B: "var(--positive)", C: "var(--accent-gold)", D: "var(--accent-gold)", F: "var(--negative)" };

  const run = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [h, n] = await Promise.all([
        analyzeRetirementHealth(values, mcResults),
        generateNarrativeSummary(values, mcResults),
      ]);
      setHealth(h); setNarr(n);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [values, mcResults]);

  return (
    <div style={sectionStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionHeaderStyle}>Plan Health &amp; Narrative</div>
        <button onClick={run} disabled={loading} style={aiButtonStyle(loading)}>
          {loading ? "Analyzing…" : health ? "Re-analyze" : "Analyze Plan"}
        </button>
      </div>
      {error && <div style={{ color: "var(--negative)", fontSize: "var(--fs-label)", marginBottom: 8 }}>Error: {error}</div>}
      {health && (<>
        <div style={{ marginBottom: 12 }}>
          <span style={{ fontSize: "var(--fs-display)", fontWeight: 700, color: gradeColor[health.grade] || "var(--text-primary)" }}>{health.grade}</span>
          <span style={{ fontSize: "var(--fs-body)", color: "var(--text-muted)", marginLeft: 8 }}>{health.score}/100</span>
          <p style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", margin: "6px 0 8px" }}>{health.summary}</p>
          {health.flags?.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {health.flags.map((f, i) => <li key={i} style={{ fontSize: "var(--fs-label)", color: "var(--accent-gold)", marginBottom: 3 }}>{f}</li>)}
            </ul>
          )}
        </div>
        <AiOutputNotice />
      </>)}
      {narr && (
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-muted)", whiteSpace: "pre-wrap", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 10 }}>
          {narr}
        </div>
      )}
    </div>
  );
}

/**
 * Notice shown beneath AI-generated text.
 *
 * Generated prose is the most advice-shaped thing in the product — it's
 * fluent, personalized to the user's own numbers, and doesn't have the
 * visible machinery that marks a chart or table as model output. It also
 * carries the usual risk of a language model saying something confidently
 * and wrongly. So every rendered block says so inline instead of relying on
 * a page footer.
 */
function AiOutputNotice() {
  return (
    <div style={{
      marginTop: 10, fontSize: 10.5, lineHeight: 1.55, color: "var(--text-muted)",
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


function RothStrategySection({ values }) {
  const [out, setOut] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const run = async () => {
    setLoading(true); setError(null);
    try { setOut(await evaluateRothStrategy(values)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  return (
    <div style={sectionStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionHeaderStyle}>Roth Conversion Strategy</div>
        <button onClick={run} disabled={loading} style={aiButtonStyle(loading)}>
          {loading ? "Evaluating…" : out ? "Re-evaluate" : "Evaluate"}
        </button>
      </div>
      {error && <div style={{ color: "var(--negative)", fontSize: "var(--fs-label)", marginBottom: 8 }}>Error: {error}</div>}
      {out && (<>
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
          <div style={{ marginBottom: 6 }}><strong style={{ color: "var(--accent-teal)" }}>Assessment:</strong> {out.assessment}</div>
          <div style={{ marginBottom: 6 }}><strong style={{ color: "var(--accent-teal)" }}>Considerations:</strong> {out.conversionAdvice}</div>
          {out.suggestedAnnualAmount > 0 && (
            <div><strong style={{ color: "var(--accent-teal)" }}>Suggested annual conversion:</strong> ${out.suggestedAnnualAmount.toLocaleString()}</div>
          )}
        </div>
        <AiOutputNotice />
      </>)}
    </div>
  );
}

function WithdrawalStrategySection({ values, mcResults, onApplyWithdrawal }) {
  const [out, setOut] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(false);
  const run = async () => {
    setLoading(true); setError(null); setApplied(false);
    try { setOut(await suggestWithdrawalOptimization(values, mcResults)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  const apply = () => {
    if (out?.recommended && onApplyWithdrawal) {
      onApplyWithdrawal(out.recommended);
      setApplied(true);
    }
  };
  const current = values?.withdrawalStrategy || "gk";
  const isDifferent = out && out.recommended && out.recommended !== current;
  return (
    <div style={sectionStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionHeaderStyle}>Withdrawal Strategy</div>
        <button onClick={run} disabled={loading} style={aiButtonStyle(loading)}>
          {loading ? "Analyzing…" : out ? "Re-analyze" : "Suggest"}
        </button>
      </div>
      {error && <div style={{ color: "var(--negative)", fontSize: "var(--fs-label)", marginBottom: 8 }}>Error: {error}</div>}
      {out && (<>
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
          <div style={{ marginBottom: 6 }}>
            <strong style={{ color: "var(--accent-teal)" }}>Current:</strong> {current}
            {" → "}
            <strong style={{ color: isDifferent ? "var(--positive)" : "var(--text-muted)" }}>Recommended: {out.recommended}</strong>
          </div>
          <div style={{ marginBottom: 6 }}><strong style={{ color: "var(--accent-teal)" }}>Reason:</strong> {out.reason}</div>
          {out.projectedRateImprovement && out.projectedRateImprovement !== "N/A" && (
            <div style={{ marginBottom: 8 }}><strong style={{ color: "var(--accent-teal)" }}>Projected improvement:</strong> {out.projectedRateImprovement}</div>
          )}
          {isDifferent && onApplyWithdrawal && (
            <button onClick={apply} disabled={applied} style={{
              ...aiButtonStyle(applied),
              background: applied ? "rgba(134,239,172,0.2)" : "var(--positive)",
              color: applied ? "var(--positive)" : "var(--bg-base)",
            }}>
              {applied ? "✓ Applied" : `Apply "${out.recommended}"`}
            </button>
          )}
        </div>
        <AiOutputNotice />
      </>)}
    </div>
  );
}

function RetirementDateSection({ values, mcResults }) {
  const [out, setOut] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const run = async () => {
    setLoading(true); setError(null);
    try { setOut(await analyzeRetirementDate(values, mcResults)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  return (
    <div style={sectionStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionHeaderStyle}>Retirement Date Analysis</div>
        <button onClick={run} disabled={loading} style={aiButtonStyle(loading)}>
          {loading ? "Analyzing…" : out ? "Re-analyze" : "Analyze"}
        </button>
      </div>
      {error && <div style={{ color: "var(--negative)", fontSize: "var(--fs-label)", marginBottom: 8 }}>Error: {error}</div>}
      {out && (<>
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-muted)", whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
          {out.narrative}
        </div>
        <AiOutputNotice />
      </>)}
    </div>
  );
}

function ChatSection({ values, mcResults }) {
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const send = async () => {
    const q = input.trim();
    if (!q || loading) return;
    setInput("");
    const next = [...history, { role: "user", content: q }];
    setHistory(next);
    setLoading(true);
    try {
      const reply = await generateChatResponse(values, mcResults, q, history);
      setHistory([...next, { role: "assistant", content: reply }]);
    } catch (e) {
      setHistory([...next, { role: "assistant", content: `**Error:** ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  };
  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };
  return (
    <div style={sectionStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionHeaderStyle}>Chat with Aira</div>
        {history.length > 0 && (
          <button onClick={() => setHistory([])} style={{ background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)", borderRadius: 4, padding: "2px 8px", fontSize: "var(--fs-small)", cursor: "pointer" }}>
            Clear
          </button>
        )}
      </div>
      <div style={{ maxHeight: 360, overflowY: "auto", marginBottom: 10, paddingRight: 4 }}>
        {history.length === 0 && (
          <div style={{ fontSize: "var(--fs-label)", color: "var(--text-faint)", fontStyle: "italic", padding: "8px 0" }}>
            Ask Aira anything about your plan — e.g. "What's my biggest risk?" or "Should I delay Social Security?"
          </div>
        )}
        {history.map((m, i) => (
          <div key={i} style={{
            background: m.role === "user" ? "var(--tint-white-04)" : "rgba(255,255,255,0.03)",
            border: "1px solid " + (m.role === "user" ? "var(--divider)" : "rgba(255,255,255,0.06)"),
            borderRadius: 8,
            padding: "8px 12px",
            marginBottom: 8,
            fontSize: "var(--fs-label)",
            color: m.role === "user" ? "var(--accent-teal)" : "var(--text-secondary)",
            whiteSpace: "pre-wrap",
            lineHeight: 1.6,
          }}>
            <div style={{ fontSize: "var(--fs-small)", fontWeight: 700, color: m.role === "user" ? "var(--text-secondary)" : "var(--accent-teal)", marginBottom: 4 }}>
              {m.role === "user" ? "You" : "Aira"}
            </div>
            {m.content}
          </div>
        ))}
        {loading && (
          <div style={{ fontSize: "var(--fs-small)", color: "var(--accent-teal)", padding: "4px 0", fontStyle: "italic" }}>Aira is thinking…</div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={loading}
          maxLength={2000}
          placeholder="Ask a question…"
          style={{
            flex: 1,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 6,
            padding: "6px 12px",
            color: "var(--text-primary)",
            fontSize: "var(--fs-label)",
            outline: "none",
          }}
        />
        <button onClick={send} disabled={loading || !input.trim()} style={aiButtonStyle(loading || !input.trim())}>
          Send
        </button>
      </div>
    </div>
  );
}

export function AiraAITab({ values, mcResults, onApplyWithdrawal }) {
  const hasKey = !!values?.geminiApiKey?.trim();
  if (!values || !mcResults) {
    return (
      <div style={{ ...sectionStyle, textAlign: "center", padding: "40px 20px" }}>
        <div style={{ fontSize: "var(--fs-body)", color: "var(--text-muted)", marginBottom: 8 }}>Monte Carlo not run yet</div>
        <div style={{ fontSize: "var(--fs-label)", color: "var(--text-faint)" }}>Press ▶ Run Monte Carlo to unlock AI analysis.</div>
      </div>
    );
  }
  return (
    <div>
      {!hasKey && (
        <div style={{
          background: "rgba(245,158,11,0.08)",
          border: "1px solid rgba(245,158,11,0.25)",
          borderRadius: 8,
          padding: "10px 14px",
          marginBottom: 12,
          fontSize: "var(--fs-label)",
          color: "var(--accent-gold)",
        }}>
          No AI key set. AI features fall back to rules-based output. {" "}
          <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-gold)", textDecoration: "underline" }}>
            Get a free key
          </a>
          {" "}then add it in Profile → Assumptions.
        </div>
      )}
      <HealthAndNarrativeSection values={values} mcResults={mcResults} />
      <RothStrategySection values={values} />
      <WithdrawalStrategySection values={values} mcResults={mcResults} onApplyWithdrawal={onApplyWithdrawal} />
      <RetirementDateSection values={values} mcResults={mcResults} />
      <ChatSection values={values} mcResults={mcResults} />
      <AiUsageBadge style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.06)" }} />
    </div>
  );
}
