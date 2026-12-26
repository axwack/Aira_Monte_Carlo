/**
 * Bring-your-own-key providers. The key itself says whose it is, so there is one key field and no provider setting.
 *
 * Every AI feature builds a Gemini request. OpenRouter and DeepSeek speak the OpenAI format, so this file
 * translates the request on the way out and the reply on the way back. Nothing else in the app knows the difference.
 */
export const PROVIDERS = {
  google: { name: "Google Gemini", owns: (id) => id.startsWith("gemini-") },
  openrouter: {
    name: "OpenRouter", base: "https://openrouter.ai/api/v1", noThinking: { reasoning: { enabled: false } },
    owns: (id) => id.includes("/"),
    models: [{ id: "deepseek/deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash (recommended)" }],
  },
  deepseek: {
    name: "DeepSeek", base: "https://api.deepseek.com", noThinking: { thinking: { type: "disabled" } },
    owns: (id) => id.startsWith("deepseek-") && !id.includes("/"),
    models: [{ id: "deepseek-flash", label: "DeepSeek Flash (recommended)" }, { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro (costs more)" }],
  },
};

// DeepSeek list prices at peak hours, $ per 1M tokens (api-docs.deepseek.com, 2026-12-26). Off-peak is half.
const DEEPSEEK_PRICE = { "deepseek-flash": [0.30, 1.20], "deepseek-v4-pro": [1.32, 3.96] };

/** "google", "openrouter", "deepseek", or null for a key we don't recognize. Null is never sent anywhere. */
export function providerOf(key) {
  const k = (key || "").trim();
  if (k.startsWith("sk-or-")) return "openrouter";
  if (/^sk-[a-z0-9]{30,40}$/i.test(k)) return "deepseek";
  return k && !k.startsWith("sk-") ? "google" : null;
}

/** The chosen model if this provider has it, else the provider's default. A leftover id from another provider is ignored. */
export const modelFor = (provider, id, googleDefault) =>
  (id && PROVIDERS[provider].owns(id) ? id : PROVIDERS[provider].models?.[0].id || googleDefault);

export function toOpenAI(payload, model) {
  const text = (c) => c.parts.map((p) => p.text || "").join("");
  const { maxOutputTokens, temperature } = payload.generationConfig || {};
  const body = {
    model, max_tokens: maxOutputTokens, temperature,
    messages: [
      ...(payload.systemInstruction ? [{ role: "system", content: text(payload.systemInstruction) }] : []),
      ...payload.contents.map((c) => ({ role: c.role === "model" ? "assistant" : "user", content: text(c) })),
    ],
  };
  const fns = payload.tools?.[0]?.functionDeclarations;
  if (fns) {
    body.tools = fns.map((f) => ({ type: "function", function: f }));
    body.tool_choice = fns.length === 1 ? { type: "function", function: { name: fns[0].name } } : "required";
  }
  return body;
}

export function fromOpenAI(data) {
  const choice = data.choices?.[0];
  const call = choice?.message?.tool_calls?.[0]?.function;
  let part = { text: choice?.message?.content || "" };
  if (call) {
    try { part = { functionCall: { name: call.name, args: JSON.parse(call.arguments || "{}") } }; }
    catch { throw new Error("The AI's answer was cut off. Please try again."); }
  }
  return {
    candidates: [{ content: { parts: [part] } }],
    usageMetadata: { promptTokenCount: data.usage?.prompt_tokens, candidatesTokenCount: data.usage?.completion_tokens, totalTokenCount: data.usage?.total_tokens },
  };
}

/** Sends a Gemini-shaped request to OpenRouter or DeepSeek. Returns { data, costUsd } with a Gemini-shaped reply. */
export async function callOpenAI(provider, apiKey, payload, model) {
  const { name, base, noThinking } = PROVIDERS[provider];
  if (payload.tools?.some((t) => t.google_search)) throw new Error(`Live Updates uses Google Search, so it needs a Google Gemini key. It doesn't work with ${name}.`);
  const post = async (extra) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ ...toOpenAI(payload, model), ...extra }),
    });
    return { status: res.status, ok: res.ok, data: await res.json().catch(() => ({})) };
  };
  let r = await post(noThinking);
  // Some OpenRouter models can't turn thinking off. Let them think, with room left for the answer.
  if (r.status === 400 && provider === "openrouter") r = await post({ max_tokens: (payload.generationConfig?.maxOutputTokens || 0) + 2000 });
  const error = r.data.error || r.data.choices?.[0]?.error;
  if (!r.ok || error) throw new Error(`${name}: ${error?.message || `HTTP ${r.status}`}`);
  const [inPrice, outPrice] = DEEPSEEK_PRICE[model] || [0, 0];
  const u = r.data.usage || {};
  const costUsd = u.cost ?? ((u.prompt_tokens || 0) * inPrice + (u.completion_tokens || 0) * outPrice) / 1e6;
  return { data: fromOpenAI(r.data), costUsd };
}

/** OpenRouter models AiRA can use: they take a forced tool call and cost at most $1 per 1M input tokens. */
export async function openRouterModels() {
  const res = await fetch(`${PROVIDERS.openrouter.base}/models`);
  if (!res.ok) return [];
  const perM = (s) => Number(s) * 1e6;
  return ((await res.json()).data || [])
    .filter((m) => m.supported_parameters?.includes("tool_choice") && !/:(batch|tee)$/.test(m.id) && perM(m.pricing?.prompt) >= 0 && perM(m.pricing.prompt) <= 1)
    .map((m) => ({ id: m.id, label: `${m.id} (${perM(m.pricing.prompt) ? `$${perM(m.pricing.prompt).toFixed(2)} in, $${perM(m.pricing.completion).toFixed(2)} out per 1M` : "free"})` }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
