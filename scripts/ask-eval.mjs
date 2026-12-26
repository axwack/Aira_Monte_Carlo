#!/usr/bin/env node
/**
 * Scores an AI model on the 27 Ask Your Plan questions. Made-up plan only. Takes a Gemini, OpenRouter or DeepSeek key.
 * fish:  read -gxs -P "Paste your AI key: " AI_KEY; node scripts/ask-eval.mjs; set -e AI_KEY
 * Uses the app's recommended model unless AI_MODEL is set. The key goes only to the company it belongs to and is never written down.
 * Writes docs/ask-your-plan-comparison.md: AiRA's free answer beside the AI's, with tokens, for the owner to judge.
 * Passes at 25 or more right runs of 27, with no wrong figure. Read every explanation yourself for misleading ones.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ASK_MODEL, checkExplanation, choosePayload, explainPayload, readChoice } from "../src/ask/askPlan.js";
import { PROVIDERS, callOpenAI, modelFor, providerOf } from "../src/ai/providers.js";
import { TEST_PLAN, samePick } from "../src/ask/questions.js";

const key = process.env.AI_KEY?.trim();
const provider = providerOf(key);
if (!provider) { console.error(key ? "AiRA doesn't recognize that key. Nothing was sent." : "Set AI_KEY first."); process.exit(2); }
const model = provider === "google" ? ASK_MODEL : modelFor(provider, process.env.AI_MODEL);
console.log(`Testing ${model} through ${PROVIDERS[provider].name}…`);
const rows = JSON.parse(readFileSync(new URL("../src/ask/answers.json", import.meta.url), "utf8"));
const used = { in: 0, out: 0, calls: 0, usd: 0 };

async function send(body) {
  if (provider !== "google") return callOpenAI(provider, key, body, model);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
  const u = data.usageMetadata || {};
  return { data, costUsd: ((u.promptTokenCount || 0) * 0.3 + ((u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0)) * 2.5) / 1e6 };   // Flash-Lite list prices
}

// Only a busy service is retried. A wrong or cut-off reply counts against the model, as it would in the app.
async function askAI(body, spent, tries = 3) {
  try {
    const { data, costUsd } = await send(body);
    const u = data.usageMetadata || {};
    spent.tokens += u.totalTokenCount || 0;
    used.calls++; used.in += u.promptTokenCount || 0; used.out += (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0); used.usd += costUsd || 0;
    return data;
  } catch (e) {
    if (tries < 2 || !/HTTP (429|5\d\d)|rate.?limit|overloaded|quota/i.test(e.message)) throw e;
    await new Promise((r) => setTimeout(r, 5000));
    return askAI(body, spent, tries - 1);
  }
}

const out = [];
const queue = [...rows];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let r; (r = queue.shift());) {
    const spent = { tokens: 0 };
    try {
      const before = r.after && rows.find((x) => x.q === r.after);
      const got = readChoice(await askAI(choosePayload(r.q, TEST_PLAN, before ? [{ question: before.q, result: before.result }] : []), spent));
      const right = samePick(r.want, got);
      let words = "", clean = true;
      if (right && r.result && !r.result.local) {   // on a miss, a visitor would never see this answer
        words = (await askAI(explainPayload(r.q, r.result), spent)).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        clean = !!checkExplanation(words, r.result.facts);
      }
      out.push({ n: r.n, q: r.q, free: r.result?.say, words, tokens: spent.tokens, right, clean, got, want: r.want, text: `${right ? "ok   " : "WRONG"} ${r.n}. ${r.q}\n      ${right ? "" : `wanted ${JSON.stringify(r.want)}, got `}${JSON.stringify(got)}${words ? `\n      ${clean ? "" : "HIDDEN BY THE CHECK: "}${words}` : ""}` });
    } catch (e) { out.push({ n: r.n, q: r.q, tokens: spent.tokens, failed: e.message, right: false, clean: true, text: `ERROR ${r.n}. ${r.q}: ${e.message}` }); }
  }
}));
out.sort((a, b) => a.n - b.n).forEach((r) => console.log(r.text));
const right = out.filter((r) => r.right).length, hidden = out.filter((r) => !r.clean).length;
console.log(`\nRight runs: ${right} of 27 (needs 25). Explanations hidden by the figure check: ${hidden}.`);
console.log(`Tokens: ${used.in} in, ${used.out} out, ${used.calls} calls. Total $${used.usd.toFixed(4)}, about $${(used.usd / 27).toFixed(5)} a question.`);
writeFileSync(new URL("../docs/ask-your-plan-comparison.md", import.meta.url), `# Ask Your Plan Accuracy Test

Model: ${model}. Right runs: ${right} of 27. Read each AI answer: is it right, clear and not misleading?

${out.map((r) => `## ${r.n}. ${r.q}

- **Run picked:** ${r.failed ? `Error: ${r.failed}` : r.right ? "Right" : `Wrong. It picked \`${JSON.stringify(r.got)}\` instead of \`${JSON.stringify(r.want)}\``}. ${r.tokens} tokens.
${r.words ? `- **Free answer:** ${r.free}\n- **AI answer${r.clean ? "" : " (hidden by the figure check)"}:** ${r.words || "None"}` : "- No AI explanation for this one."}`).join("\n\n")}
`);
process.exit(right >= 25 ? 0 : 1);
