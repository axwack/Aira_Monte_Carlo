#!/usr/bin/env node
/**
 * Scores Gemini on the 27 Ask Your Plan questions. Made-up plan only.
 * fish:  read -s -x GEMINI_API_KEY; node scripts/ask-eval.mjs
 * Writes docs/ask-your-plan-comparison.md: AiRA's free answer beside the AI's, with tokens, for the owner to judge.
 * Passes at 25 or more right runs of 27, with no wrong figure. Read every explanation yourself for misleading ones.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ASK_MODEL, checkExplanation, choosePayload, explainPayload, readChoice } from "../src/ask/askPlan.js";
import { TEST_PLAN, samePick } from "../src/ask/questions.js";

const key = process.env.GEMINI_API_KEY?.trim();
if (!key) { console.error("Set GEMINI_API_KEY first."); process.exit(2); }
const rows = JSON.parse(readFileSync(new URL("../src/ask/answers.json", import.meta.url), "utf8"));
const used = { in: 0, out: 0, calls: 0 };

async function gemini(body, spent, tries = 3) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${ASK_MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
  if ((res.status === 429 || res.status >= 500) && tries > 1) { await new Promise((r) => setTimeout(r, 8000)); return gemini(body, spent, tries - 1); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
  const u = data.usageMetadata || {};
  spent.tokens += u.totalTokenCount || 0;
  used.calls++; used.in += u.promptTokenCount || 0; used.out += (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0);
  return data;
}

const out = [];
const queue = [...rows];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let r; (r = queue.shift());) {
    const spent = { tokens: 0 };
    try {
      const before = r.after && rows.find((x) => x.q === r.after);
      const got = readChoice(await gemini(choosePayload(r.q, TEST_PLAN, before ? [{ question: before.q, result: before.result }] : []), spent));
      const right = samePick(r.want, got);
      let words = "", clean = true;
      if (r.result && !r.result.local) {
        words = (await gemini(explainPayload(r.q, r.result), spent)).candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        clean = !!checkExplanation(words, r.result.facts);
      }
      out.push({ n: r.n, q: r.q, free: r.result?.say, words, tokens: spent.tokens, right, clean, text: `${right ? "ok   " : "WRONG"} ${r.n}. ${r.q}\n      ${right ? "" : `wanted ${JSON.stringify(r.want)}, got `}${JSON.stringify(got)}${words ? `\n      ${clean ? "" : "HIDDEN BY THE CHECK: "}${words}` : ""}` });
    } catch (e) { out.push({ n: r.n, q: r.q, tokens: spent.tokens, failed: e.message, right: false, clean: true, text: `ERROR ${r.n}. ${r.q}: ${e.message}` }); }
  }
}));
out.sort((a, b) => a.n - b.n).forEach((r) => console.log(r.text));
const right = out.filter((r) => r.right).length, hidden = out.filter((r) => !r.clean).length;
const cost = (used.in * 0.3 + used.out * 2.5) / 1e6;
console.log(`\nRight runs: ${right} of 27 (needs 25). Explanations hidden by the figure check: ${hidden}.`);
console.log(`Tokens: ${used.in} in, ${used.out} out, ${used.calls} calls. About $${(cost / 27).toFixed(5)} a question at Flash-Lite prices.`);
writeFileSync(new URL("../docs/ask-your-plan-comparison.md", import.meta.url), `# Is The AI Answer Worth 10 Cents?

Right runs: ${right} of 27. Mark each AI answer Yes or No.

${out.map((r) => `## ${r.n}. ${r.q}

- **Run picked:** ${r.failed ? `Error: ${r.failed}` : r.right ? "Right" : "Wrong"}. ${r.tokens} tokens, ${Math.ceil(r.tokens / 1000)} credits at today's rate.
${r.words ? `- **Free answer:** ${r.free}\n- **AI answer${r.clean ? "" : " (hidden by the figure check)"}:** ${r.words || "None"}\n- **Worth 10 cents?**` : "- No AI explanation for this one."}`).join("\n\n")}
`);
process.exit(right >= 25 ? 0 : 1);
