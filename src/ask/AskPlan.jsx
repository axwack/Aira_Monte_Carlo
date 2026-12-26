import React, { useContext, useEffect, useRef, useState } from "react";
import { NavContext } from "../NavContext";
import { outcomeFor } from "../Outcome";
import { SectionDisclaimer } from "../report/SectionDisclaimer.jsx";
import { chooseRun, explainRun } from "../ai/ai-analysis.js";
import { PROVIDERS, providerOf } from "../ai/providers.js";
import { CANNOT, declined, checkExplanation, checkRequest, runRequest } from "./askPlan.js";

export const FREE_ANSWERS = 5;
const PASS = { price: "$29", answers: 500 };
const COUNT_KEY = "aira_ask_preview_v1";
const month = () => new Date().toISOString().slice(0, 7);
const readUsed = () => { try { const c = JSON.parse(localStorage.getItem(COUNT_KEY)); return c?.month === month() ? c.used : 0; } catch { return 0; } };

// Starters name their run, so they work without a key and never depend on the AI reading them right.
const STARTERS = [
  { q: "What is the earliest I could retire?", name: "earliest_retirement", args: {} },
  { q: "How much could I spend each year?", name: "highest_spending", args: {} },
  { q: "What could break my plan?", name: "biggest_risk", args: {} },
  { q: "What if the market crashes right when I retire?", name: "stress_test", args: { event: "crash" } },
  { q: "What are you assuming about me?", name: "list_assumptions", args: {} },
];

// Theme tokens only, so the brand kit (light) and the dark theme both apply without a second set of rules.
const CSS = `
  .ask { margin-bottom:20px; background:var(--card-bg); border-color:var(--card-border); box-shadow:var(--card-shadow); padding:22px 24px; color:var(--text-secondary); font-size:var(--fs-body); line-height:1.6; }
  .ask h3, .ask h4, .ask p { margin:0; }
  .ask h3 { font-size:calc(var(--fs-h1) * 1.2); font-weight:600; line-height:1.25; letter-spacing:-0.01em; color:var(--text-primary); }
  .ask h4 { font-size:var(--fs-h1); font-weight:700; line-height:1.3; color:var(--text-primary); }
  .ask-head { display:flex; flex-wrap:wrap; gap:4px 20px; align-items:baseline; justify-content:space-between; }
  .ask-note { font-size:var(--fs-label); color:var(--text-muted); line-height:1.55; }
  .ask-turn { padding:22px 0; border-top:1px solid var(--divider); }
  .ask-turn:first-child { margin-top:20px; }
  details.ask-turn:not([open]) { padding:12px 0; }
  .ask-turn summary h4 { display:inline; }
  .ask-turn:not([open]) summary h4 { font-size:var(--fs-body); font-weight:600; color:var(--text-secondary); }
  .ask-answer { font-size:var(--fs-h2); line-height:1.5; color:var(--text-secondary); margin:8px 0 0 !important; white-space:pre-wrap; text-wrap:pretty; }
  .ask-table { border-collapse:collapse; table-layout:fixed; width:100%; margin:18px 0 14px; font-size:var(--fs-body); }
  .ask-table th, .ask-table td { width:30%; padding:11px 0 11px 16px; border-bottom:1px solid var(--divider); text-align:right; vertical-align:baseline; font-weight:400; }
  .ask-table th:first-child { width:40%; padding-left:0; text-align:left; }
  .ask-table thead th { font-size:var(--fs-label); font-weight:600; color:var(--text-muted); border-bottom-color:var(--card-border); }
  .ask-table tbody th { color:var(--text-secondary); }
  .ask-table td { color:var(--text-primary); font-family:var(--font-mono); font-variant-numeric:tabular-nums; }
  .ask-table td.ask-word { font-family:var(--font-sans); font-weight:600; }
  .ask-words th, .ask-words td, .ask-words td.ask-word { width:60%; text-align:left; font-family:var(--font-sans); }
  .ask-table td.ask-blank { font-weight:600; color:var(--limit-text, var(--accent-gold)); }
  .ask-list { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 300px), 1fr)); column-gap:28px; border-top:1px solid var(--divider); }
  .ask-q { width:100%; height:100%; min-height:46px; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 0; background:none; border:0; border-bottom:1px solid var(--divider); color:var(--text-primary); font:inherit; text-align:left; cursor:pointer; transition:color 150ms ease-out; }
  .ask-q svg { flex:none; color:var(--accent); }
  .ask-q:hover:not(:disabled) { color:var(--accent); }
  .ask-q:disabled { opacity:0.5; cursor:not-allowed; }
  .ask-form { display:flex; gap:10px; margin-top:20px; }
  .ask-form input { flex:1; min-width:0; box-sizing:border-box; min-height:46px; padding:10px 14px; background:var(--bg-base); border:1px solid var(--card-border); border-radius:var(--radius-btn); color:var(--text-primary); caret-color:var(--accent); font-size:var(--fs-h2); font-family:inherit; }
  .ask-form input::placeholder { color:var(--text-muted); opacity:1; }
  .ask .mbtn.on { min-height:46px; padding:0 22px; font-size:var(--fs-body); font-weight:600; }
  .ask-link { background:none; border:0; padding:8px 0; font:inherit; font-size:var(--fs-label); color:var(--accent); text-decoration:underline; text-underline-offset:3px; cursor:pointer; text-align:left; }
  .ask button:focus-visible, .ask input:focus-visible, .ask summary:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  .ask summary { cursor:pointer; }
  @media (max-width:560px) { .ask { padding:18px 16px; } .ask-table th, .ask-table td { padding-left:10px; } }
  @media (prefers-reduced-motion:reduce) { .ask-q { transition:none; } }
`;

// Kept outside the component so switching sub-tabs does not lose the conversation. Never saved to disk.
let kept = [];

/** Ask Your Plan. AI picks the run, AiRA calculates, AI explains. The plan itself never changes. */
/** `typed` turns on the typed box, the AI, the free-answer count and the pass. Without it, only the starters show and nothing leaves the browser. */
export default function AskPlan({ params, env, aiKey, typed = false }) {
  const nav = useContext(NavContext);
  const [turns, setTurns] = useState(kept);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [used, setUsed] = useState(readUsed);
  const [told, setTold] = useState(false);
  const end = useRef(null);
  const alive = useRef(true);
  const hasKey = typed && !!aiKey?.geminiApiKey?.trim();
  const left = typed ? Math.max(0, FREE_ANSWERS - used) : FREE_ANSWERS;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { kept = turns; if (turns.length) end.current?.scrollIntoView?.({ block: "nearest" }); }, [turns]);

  const count = (n) => { if (!typed) return; const next = Math.max(0, readUsed() + n); localStorage.setItem(COUNT_KEY, JSON.stringify({ month: month(), used: next })); setUsed(next); };
  const add = (turn) => { kept = [...(typed ? kept : kept.filter((t) => t.question !== turn.question)), { id: `${Date.now()}-${kept.length}`, plan: params, ...turn }]; if (alive.current) setTurns(kept); };

  const ask = async (question, preset) => {
    if (!question || busy || left === 0) return;
    setQ("");
    try {
      let pick = preset;
      if (!pick) {
        if (!hasKey) return add({ question, answer: "This preview needs your own AI key (Google Gemini, OpenRouter or DeepSeek) to read a typed question. Add it in Plan Inputs, Settings, under AI Assistant, or try one of the questions below." });
        setBusy("Reading your question…");
        pick = await chooseRun(aiKey, question, params, turns);
      }
      if (pick.name === "ask_user") return add({ question, answer: String(pick.args?.question || "Could you say a bit more?").slice(0, 300) });
      if (pick.name === "cannot_calculate") return add({ question, answer: declined(pick.args?.topic), taxRoom: pick.args?.topic === "roth_conversion" });
      const again = pick.name === "explain_last_answer" && [...turns].reverse().find((t) => t.result)?.result;
      const problem = !again && checkRequest(pick.name, pick.args, params);
      if (problem || (pick.name === "explain_last_answer" && !again)) return add({ question, answer: problem || CANNOT });
      if (!again) { setBusy("Running your plan…"); await new Promise((r) => setTimeout(r, 30)); }
      const result = again || await runRequest(pick.name, pick.args, params, env);
      let words = null;
      if (hasKey && !result.local) {
        setBusy("Writing the answer…");
        words = checkExplanation(await explainRun(aiKey, question, result).catch(() => ""), result.facts);
      }
      add({ question, answer: words || result.say, byAi: !!words, result, repeat: !!again });
      if (!again && result.counted) count(1);
    } catch (e) {
      console.error("[ask]", e);
      add({ question, answer: `That didn't work, and it wasn't counted. ${e.message || ""}` });
    } finally { if (alive.current) setBusy(""); }
  };

  const wrong = (turn) => {
    kept = kept.map((t) => (t.id === turn.id ? { ...t, reported: true } : t));
    setTurns(kept);
    if (turn.result.counted) count(-1);
  };

  return (
    <section className="chart-card ask" aria-labelledby="ask-title">
      <style>{CSS}</style>
      <div className="ask-head">
        <h3 id="ask-title">Ask Your Plan</h3>
        {typed && <span className="ask-note">{left} Of {FREE_ANSWERS} Free Answers Left This Month</span>}
      </div>
      <p style={{ marginTop: 6 }}>{typed ? "Ask a what-if question." : "Pick a question."} AiRA runs your plan to answer it. Nothing in your plan changes.</p>

      <div role="log" aria-live="polite">
        {turns.map((t, i) => <Turn key={t.id} turn={t} open={i === turns.length - 1} stale={t.plan !== params} onWrong={typed ? () => wrong(t) : null} nav={nav} />)}
        {busy && <p role="status" className="ask-note" style={{ padding: "14px 0" }}>{busy}</p>}
        <div ref={end} />
      </div>

      {left > 0 ? (
        <>
          {(turns.length === 0 || !hasKey) && (
            <ul className="ask-list" aria-label="Questions to try" style={{ marginTop: turns.length ? 0 : 20 }}>
              {STARTERS.map((s) => (
                <li key={s.q}>
                  <button type="button" className="ask-q" disabled={!!busy} onClick={() => ask(s.q, s)}>
                    {s.q}
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {typed && <form className="ask-form" onSubmit={(e) => { e.preventDefault(); ask(q.trim()); }}>
            <input type="text" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} aria-label="Ask a question about your plan" placeholder="What if I retire at 60 and spend 10% less?" />
            <button type="submit" className="mbtn on" disabled={!!busy || !q.trim()}>Ask</button>
          </form>}
          {typed && !hasKey && nav && <button type="button" className="ask-link" onClick={() => nav("assumptions", null, 6)}>Add An AI Key (Settings, AI Assistant) To Type Your Own Questions</button>}
        </>
      ) : (
        <section className="ask-turn" aria-label="Ask Your Plan Pass">
          <h4>You've Used Your {FREE_ANSWERS} Free Answers This Month</h4>
          <p style={{ margin: "6px 0 14px" }}>The Ask Your Plan Pass will be {PASS.price} once for 12 months and {PASS.answers} answers. It won't renew on its own.</p>
          {told ? <span role="status">Thanks. In this preview, nothing was sent.</span>
            : <button type="button" className="mbtn on" onClick={() => setTold(true)}>Tell Me When It's Available</button>}
          <div><button type="button" className="ask-link" onClick={() => { localStorage.removeItem(COUNT_KEY); setUsed(0); setTold(false); }}>Preview Only: Reset My Count</button></div>
        </section>
      )}

      {typed && <details className="ask-note" style={{ marginTop: 18 }}>
        <summary>What Is Sent To {PROVIDERS[providerOf(aiKey?.geminiApiKey)]?.name || "Your AI Provider"}</summary>
        <p style={{ marginTop: 6 }}>Your question and up to three recent ones with their runs, and from your plan: your age, retirement age, plan-to age, yearly spending, Social Security age and stock share. Then the result AiRA calculated, so it can be explained. The list of what AiRA is using about you stays in your browser. Your name, birth date, accounts and addresses are not sent, unless you type them.</p>
        <p style={{ marginTop: 6 }}>Your key pays for each question, and the company it belongs to may keep what it receives under its own privacy policy. OpenRouter also passes questions on to the companies that run its models.</p>
      </details>}
      <div style={{ marginTop: 18 }}><SectionDisclaimer summary="Answers describe your own figures. They are not recommendations.">
        AiRA calculates every number.{typed && " AI chooses which calculation to run and writes the explanation, and it can misread a question, so check what was run."} Discuss any decision with a licensed financial, tax or legal professional.
      </SectionDisclaimer></div>
    </section>
  );
}

const outcomeCell = (rate) => {
  const o = outcomeFor(rate);
  return o && <span style={{ color: o.color }} data-outcome={o.key}><span aria-hidden="true">{o.shape}</span> {o.word}</span>;
};

/** One header row and one value per cell: [label, today, with the change], [label, success rate, outcome], or [label, value]. */
function tableOf({ rows, rates, local }) {
  if (local) return [["What AiRA Uses", "Value"], rows];
  if (rates?.length === rows.length && rows.length > 1) return [["Test", "Success Rate", "Outcome"], rows.map(([l, v], i) => [l, v, outcomeCell(rates[i][0])])];
  const compares = rows.some((r) => r[2]);
  const cells = rows.flatMap(([l, a, b], i) => [
    compares ? [l, a, b] : [l, a],
    ...(rates?.[i] ? [["Outcome", ...rates[i].slice(0, compares ? 2 : 1).map(outcomeCell)]] : []),
  ]);
  return [compares ? ["Measure", "Today", "With The Change"] : ["Measure", "Today"], cells];
}

/** The newest turn is open and earlier ones collapse. The shared `name` lets only one be open at a time. */
function Turn({ turn, open, stale, onWrong, nav }) {
  const result = turn.repeat ? null : turn.result;
  const [head, rows] = result ? tableOf(result) : [];
  return (
    <details className="ask-turn" name="ask-turn" open={open}>
      <summary><h4>{turn.question}</h4></summary>
      {stale && <p role="status" className="ask-note" style={{ marginTop: 6 }}>Your plan inputs have changed since this answer. Ask again to update it.</p>}
      <p className="ask-answer">{turn.answer}</p>
      {turn.taxRoom && nav && <button type="button" className="ask-link" onClick={() => nav("scenarios", "roth")}>Open Roth Conversions, Then Choose Tax Room</button>}
      {result && (
        <>
          <table className={`ask-table${result.local ? " ask-words" : ""}`}>
            <caption className="sr-only">{result.title}</caption>
            <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(([label, ...values]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {values.map((v, j) => {
                    const blank = result.local && v === null;
                    return <td key={j} className={blank ? "ask-word ask-blank" : typeof v === "string" ? undefined : "ask-word"}>{blank ? "Not Entered" : v}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!result.local && <p className="ask-note"><strong>What AiRA Ran:</strong> {result.ran.join(". ")}.</p>}
          {result.assumed.length > 0 && <p className="ask-note"><strong>Assumed:</strong> {result.assumed.join(" ")}</p>}
          <div className="ask-note" style={{ display: "flex", flexWrap: "wrap", gap: "0 16px", alignItems: "center", marginTop: 4 }}>
            {onWrong && <span>{turn.byAi ? "Explained by AI. Numbers by AiRA." : "Written by AiRA. No AI wording."}</span>}
            {result.local && nav && <button type="button" className="ask-link" onClick={() => nav("assumptions")}>Open Plan Inputs</button>}
            {onWrong && (turn.reported ? <span role="status">{result.counted ? "Answer returned. Thank you." : "Thank you."}</span> : <button type="button" className="ask-link" onClick={onWrong}>This Looks Wrong</button>)}
          </div>
        </>
      )}
    </details>
  );
}
