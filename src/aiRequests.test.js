import { figuresSupported, mergeNotes, parseLiveCards, liveTopics, livePrompt, planFacts, checkWording } from "./ai/aiRequests.js";
import { onRequestPost } from "../functions/api/analyze.js";

const facts = planFacts({ wrPct: 4.6, port: 1647300, sp: 72000, currentAge: 52, retireAge: 60, endAge: 90, stateOfResidence: "Ohio", ssb: 30000, ssAge: 67,
  accounts: [{ category: "pretax", balance: 1000000 }, { category: "roth", balance: 647300 }] }, { rate: 0.965 });

describe("figure check", () => {
  test.each([
    "Your $1,647,300 portfolio funds $72,000 a year.", "About $1.65M is saved.", "At 96.5% success, retiring at 60 holds up.",
    "Your 401(k) is pre-tax.", "No figures here.", "The Rule of 55 may apply.",
  ])("accepts %s", (t) => expect(figuresSupported(t, facts)).toBe(true));
  test.each([
    "You would save $14,200 in tax.", "The IRMAA line is $218,000.", "About $2,000,000 is saved.", "Success is 72%.",
    "Convert by 2031.", "This doubles your tax.", "You have $1.65K.", "At 61 you can stop.", "A 60% share is Roth.",
  ])("rejects %s", (t) => expect(figuresSupported(t, facts)).toBe(false));
});

test("AI notes are merged onto AiRA's cards only; bad notes are hidden and no card is added", () => {
  const cards = [{ id: "a", action: "Bridge to 67", reason: "" }, { id: "b", action: "x", reason: "" }, { id: "c", action: "y", reason: "" }];
  const out = mergeNotes(cards, { annotated: [{ id: "a", aiNote: "The gap runs from 60 to 67." }, { id: "b", aiNote: "Saves $9,999." }, { id: "zz", aiNote: "new" }], new_cards: [{ action: "invented" }] }, facts);
  expect(out.map((c) => [c.id, !!c.aiNote, c.aiHidden])).toEqual([["a", true, false], ["b", false, true], ["c", false, false]]);
});

describe("live updates", () => {
  const now = new Date(2026, 11, 24);
  const card = (o) => JSON.stringify({ priority: "red", category: "Law", action: "A rule changed.", aiNote: "Rule text", source: "ssa.gov", ...o });
  const candidate = (cards, meta) => ({ content: { parts: [{ text: `<cards>[${cards.join(",")}]</cards>` }] }, groundingMetadata: meta });
  const chunk = (title, uri = "https://vertexaisearch.example/r/1") => ({ web: { uri, title } });

  test("topics follow the calendar", () => {
    expect(liveTopics({}, now).join()).toMatch(/2026 2027/);
    expect(liveTopics({}, new Date(2028, 5, 1)).join()).not.toMatch(/2026|2027/);
    expect(livePrompt({}, now)).toContain("December 24, 2026");
  });
  test("a card with no returned link is dropped, whatever source it names", () => {
    expect(parseLiveCards(candidate([card()], {}), now)).toEqual({ cards: [], searchHtml: "" });
    expect(parseLiveCards(candidate([card()], { groundingChunks: [chunk("blog.com")] }), now).cards).toEqual([]);
    expect(parseLiveCards(candidate([card()], { groundingChunks: [chunk("ssa.gov", "javascript:alert(1)")] }), now).cards).toEqual([]);
  });
  test("links come from Google: by cited words, or by the site named", () => {
    const meta = { groundingChunks: [chunk("ssa.gov"), chunk("irs.gov", "https://x.example/2")], groundingSupports: [{ segment: { text: "Second rule" }, groundingChunkIndices: [1] }] };
    const { cards } = parseLiveCards(candidate([card(), card({ aiNote: "Second rule", source: "made up" })], meta), now);
    expect(cards.map((c) => c.links.map((l) => l.title))).toEqual([["ssa.gov"], ["irs.gov"]]);
    expect(cards[0].priority).toBe("yellow");
  });
  test("an answer cut off midway keeps its complete cards", () => {
    const c = { content: { parts: [{ text: `<cards>[${card()},{"category":"x","act` }] }, groundingMetadata: { groundingChunks: [chunk("ssa.gov")] } };
    expect(parseLiveCards(c, now).cards).toHaveLength(1);
  });
});

describe("AI wording", () => {
  const vars = { "a.before": "80.0%", "a.after": "85.0%" };
  test("fills AiRA's figures", () => expect(checkWording("It moves from {{a.before}} to {{a.after}}.", vars)).toBe("It moves from 80.0% to 85.0%."));
  test.each(["It rises 5 points to {{a.after}}.", "It doubles.", "See {{b.after}}.", "Two years matter.", "You should retire later.", "It is guaranteed.", "Broken {{a.after}", ""])(
    "rejects %s", (t) => expect(checkWording(t, vars)).toBeNull());
});

test("server: a retired pinned model falls back, and unused AI types are gone", async () => {
  const urls = [];
  global.fetch = jest.fn(async (u) => { urls.push(u); return urls.length === 1 ? { ok: false, status: 404, text: async () => "gone" } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }) }; });
  const call = (body) => onRequestPost({ env: {}, request: new Request("https://x/api/analyze", { method: "POST", body: JSON.stringify({ apiKey: "k", values: {}, ...body }) }) });
  expect(await (await call({ type: "planwording", findings: ["x"] })).json()).toMatchObject({ text: "ok" });
  expect(urls[0]).toContain("/gemini-3.5-flash-lite:");
  expect(urls[1]).toContain("/gemini-flash-lite-latest:");
  expect((await call({ type: "chat" })).status).toBe(400);
  delete global.fetch;
});
