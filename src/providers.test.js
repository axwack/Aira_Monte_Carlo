import { providerOf, modelFor, toOpenAI } from "./ai/providers.js";
import * as credits from "./billing/credits.js";
import { chooseRun, explainRun, generateTimeSensitiveCards } from "./ai/ai-analysis.js";

// Made-up keys in each company's shape.
const DEEPSEEK = `sk-${"a1".repeat(16)}`, OPENROUTER = `sk-or-v1-${"b2".repeat(32)}`, GOOGLE = `AIza${"c".repeat(35)}`;
const plan = { currentAge: 55, retireAge: 62, endAge: 90, sp: 80_000, ssAge: 67, port: 1_000_000, accounts: [] };
const reply = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
const toolReply = { choices: [{ message: { tool_calls: [{ function: { name: "change_plan", arguments: '{"retireAge":57}' } }] } }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
const sent = (n = 0) => { const [url, o] = global.fetch.mock.calls[n]; return { url, auth: o.headers.Authorization, body: JSON.parse(o.body) }; };

beforeEach(() => { localStorage.clear(); global.fetch = jest.fn(() => reply(toolReply)); });
afterEach(() => { delete global.fetch; });

test("the key says whose it is, and other companies' keys are refused", () => {
  expect([GOOGLE, OPENROUTER, DEEPSEEK, ` ${DEEPSEEK} `].map(providerOf)).toEqual(["google", "openrouter", "deepseek", "deepseek"]);
  expect(["", undefined, "sk-ant-api03-abc", `sk-proj-${"a".repeat(40)}`, `sk-${"a".repeat(48)}`].map(providerOf)).toEqual([null, null, null, null, null]);
});

test("an unrecognized key is never sent anywhere", async () => {
  await expect(chooseRun({ geminiApiKey: "sk-ant-api03-abc" }, "Retire at 57?", plan, [])).rejects.toThrow(/recognize/);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("a model left over from another provider is ignored", () => {
  expect(modelFor("deepseek", "gemini-flash-latest")).toBe("deepseek-flash");
  expect(modelFor("deepseek", "deepseek/deepseek-v4.1-flash")).toBe("deepseek-flash");
  expect(modelFor("openrouter", "z-ai/glm-5.3:free")).toBe("z-ai/glm-5.3:free");
  expect(modelFor("google", "deepseek-flash", "gemini-flash-latest")).toBe("gemini-flash-latest");
});

test("DeepSeek: key goes only to DeepSeek, a run must be picked, and the pick comes back", async () => {
  await expect(chooseRun({ geminiApiKey: DEEPSEEK }, "Retire at 57?", plan, [])).resolves.toEqual({ name: "change_plan", args: { retireAge: 57 } });
  const { url, auth, body } = sent();
  expect(url).toBe("https://api.deepseek.com/chat/completions");
  expect(auth).toBe(`Bearer ${DEEPSEEK}`);
  expect(body).toMatchObject({ model: "deepseek-flash", tool_choice: "required", thinking: { type: "disabled" }, max_tokens: 512 });
  expect(body.tools.map((t) => t.function.name)).toContain("change_plan");
  expect(body.messages.map((m) => m.role)).toEqual(["system", "user"]);
});

test("OpenRouter: uses the chosen model, and retries a model that can't stop thinking", async () => {
  global.fetch.mockReturnValueOnce(reply({ error: { message: "Reasoning is mandatory" } }, 400));
  await chooseRun({ geminiApiKey: OPENROUTER, geminiModel: "z-ai/glm-5.3:free" }, "Retire at 57?", plan, []);
  expect(sent(0).url).toBe("https://openrouter.ai/api/v1/chat/completions");
  expect(sent(0).body).toMatchObject({ model: "z-ai/glm-5.3:free", reasoning: { enabled: false } });
  expect(sent(1).body.reasoning).toBeUndefined();
  expect(sent(1).body.max_tokens).toBe(2512);
});

test("a written answer comes back as text, and a provider's error is shown with its name", async () => {
  global.fetch.mockReturnValueOnce(reply({ choices: [{ message: { content: "It lasts." } }] }));
  await expect(explainRun({ geminiApiKey: DEEPSEEK }, "Why?", { title: "t", say: "s", facts: [], rows: [] })).resolves.toBe("It lasts.");
  global.fetch.mockReturnValueOnce(reply({ error: { message: "Insufficient Balance" } }, 402));
  await expect(chooseRun({ geminiApiKey: DEEPSEEK }, "Why?", plan, [])).rejects.toThrow("DeepSeek: Insufficient Balance");
  global.fetch.mockReturnValueOnce(reply({ choices: [{ message: { tool_calls: [{ function: { name: "change_plan", arguments: '{"reti' } }] } }] }));
  await expect(chooseRun({ geminiApiKey: DEEPSEEK }, "Why?", plan, [])).rejects.toThrow(/cut off/);
});

test("Live Updates says it needs Gemini instead of answering without a search", async () => {
  await expect(generateTimeSensitiveCards({ ...plan, geminiApiKey: DEEPSEEK }, null)).rejects.toThrow(/needs a Google Gemini key/);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("a Gemini key still goes to Google, on the model picked for this job", async () => {
  global.fetch.mockReturnValueOnce(reply({ candidates: [{ content: { parts: [{ functionCall: { name: "current_plan", args: {} } }] } }] }));
  await expect(chooseRun({ geminiApiKey: GOOGLE, geminiModel: "gemini-pro-latest" }, "How am I doing?", plan, [])).resolves.toEqual({ name: "current_plan", args: {} });
  expect(global.fetch.mock.calls[0][0]).toMatch(/generativelanguage\.googleapis\.com.*gemini-flash-lite-latest/);
});

test("chat history keeps who said what, and one function is forced by name", () => {
  const b = toOpenAI({ contents: [{ role: "user", parts: [{ text: "a" }] }, { role: "model", parts: [{ text: "b" }] }], tools: [{ functionDeclarations: [{ name: "score" }] }] }, "m");
  expect(b.messages).toEqual([{ role: "user", content: "a" }, { role: "assistant", content: "b" }]);
  expect(b.tool_choice).toEqual({ type: "function", function: { name: "score" } });
});

test("someone paying with AiRA credits never sends their own key to AiRA's server", async () => {
  jest.spyOn(credits, "getStoredJWT").mockReturnValue("jwt");
  global.fetch.mockReturnValue(reply({ cards: [], _credits_remaining: 10 }));
  await generateTimeSensitiveCards({ ...plan, geminiApiKey: DEEPSEEK }, null);
  const [url, o] = global.fetch.mock.calls[0];
  expect(url).toBe("/api/analyze");
  expect(o.body).toContain('"currentAge":55');
  expect(o.body).not.toContain(DEEPSEEK);
});

test("the AI key travels in the exported file, a key already in the browser wins on import, and people are warned", () => {
  const app = require("fs").readFileSync(require("path").join(__dirname, "App.jsx"), "utf8");
  expect(app).toMatch(/function exportProfile[\s\S]{0,250}JSON\.stringify\(values, null, 2\)/);
  expect(app).toContain("geminiApiKey: prev.geminiApiKey || data.geminiApiKey ||");
  expect(app).toContain("Exported plan files include your key, so keep them private.");
});
