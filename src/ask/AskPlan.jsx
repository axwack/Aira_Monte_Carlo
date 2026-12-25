import React, { useContext, useEffect, useRef, useState } from "react";
import { NavContext } from "../NavContext";
import { SectionDisclaimer } from "../report/SectionDisclaimer.jsx";
import { chooseRun, explainRun } from "../ai/ai-analysis.js";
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
  { q: "What if the market crashes right when I retire?", name: "stress_test", args: { event: "crash" } },
];

const body = { fontSize: "var(--fs-body)", color: "var(--text-secondary)", lineHeight: 1.65 };
const small = { fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.55 };
const link = { background: "none", border: 0, padding: "6px 0", font: "inherit", fontSize: "var(--fs-small)", color: "var(--accent)", textDecoration: "underline", cursor: "pointer" };
const pill = { padding: "8px 14px", minHeight: 40, borderRadius: 20, border: "1px solid var(--tint-white-12)", background: "var(--row-highlight)", color: "var(--text-primary)", fontSize: "var(--fs-body)", fontFamily: "inherit", cursor: "pointer", textAlign: "left" };

// Kept outside the component so switching sub-tabs does not lose the conversation. Never saved to disk.
let kept = [];

/** Ask Your Plan. AI picks the run, AiRA calculates, AI explains. The plan itself never changes. */
export default function AskPlan({ params, env, aiKey }) {
  const nav = useContext(NavContext);
  const [turns, setTurns] = useState(kept);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [used, setUsed] = useState(readUsed);
  const [told, setTold] = useState(false);
  const end = useRef(null);
  const alive = useRef(true);
  const hasKey = !!aiKey?.geminiApiKey?.trim();
  const left = Math.max(0, FREE_ANSWERS - used);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { kept = turns; if (turns.length) end.current?.scrollIntoView?.({ block: "nearest" }); }, [turns]);

  const count = (n) => { const next = Math.max(0, readUsed() + n); localStorage.setItem(COUNT_KEY, JSON.stringify({ month: month(), used: next })); setUsed(next); };
  const add = (turn) => { kept = [...kept, { id: `${Date.now()}-${kept.length}`, ...turn }]; if (alive.current) setTurns(kept); };

  const ask = async (question, preset) => {
    if (!question || busy || left === 0) return;
    setQ("");
    try {
      let pick = preset;
      if (!pick) {
        if (!hasKey) return add({ question, answer: "This preview needs your Gemini key to read a typed question. Add it in Plan Inputs, Settings, under AI Assistant, or try one of the questions below." });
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
      if (hasKey) {
        setBusy("Writing the answer…");
        words = checkExplanation(await explainRun(aiKey, question, result).catch(() => ""), result.facts);
      }
      add({ question, answer: words || result.say, byAi: !!words, result, repeat: !!again });
      if (!again) count(1);
    } catch (e) {
      console.error("[ask]", e);
      add({ question, answer: `That didn't work, and it wasn't counted. ${e.message || ""}` });
    } finally { if (alive.current) setBusy(""); }
  };

  const wrong = (turn) => {
    kept = kept.map((t) => (t.id === turn.id ? { ...t, reported: true } : t));
    setTurns(kept);
    count(-1);
  };

  return (
    <div className="chart-card">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "baseline", justifyContent: "space-between" }}>
        <h3 style={{ fontSize: "var(--fs-h2)", fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>Ask Your Plan</h3>
        <span style={small}>{left} Of {FREE_ANSWERS} Free Answers Left This Month</span>
      </div>
      <p style={{ ...body, margin: "6px 0 14px" }}>Ask a what-if question. AiRA runs your plan to answer it. Nothing in your plan changes.</p>

      <div role="log" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {turns.map((t) => <Turn key={t.id} turn={t} onWrong={() => wrong(t)} nav={nav} />)}
        {busy && <div role="status" style={small}>{busy}</div>}
        <div ref={end} />
      </div>

      {left > 0 ? (
        <>
          {(turns.length === 0 || !hasKey) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: turns.length ? "18px 0 0" : "0 0 14px" }}>
              {STARTERS.map((s) => <button key={s.q} type="button" style={pill} disabled={!!busy} onClick={() => ask(s.q, s)}>{s.q}</button>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); ask(q.trim()); }} style={{ display: "flex", gap: 8, marginTop: turns.length ? 18 : 0 }}>
            <input type="text" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} aria-label="Ask a question about your plan" placeholder="What if I retire at 60 and spend 10% less?"
              style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "10px 14px", minHeight: 44, background: "var(--row-highlight)", border: "1px solid var(--tint-white-12)", borderRadius: 9, color: "var(--text-primary)", fontSize: "var(--fs-body)", fontFamily: "inherit" }} />
            <button type="submit" className="mbtn" disabled={!!busy || !q.trim()} style={{ minHeight: 44, padding: "0 18px" }}>Ask</button>
          </form>
          {!hasKey && nav && <button type="button" style={link} onClick={() => nav("assumptions", null, 6)}>Add A Gemini Key (Settings, AI Assistant) To Type Your Own Questions</button>}
        </>
      ) : (
        <section aria-label="Ask Your Plan Pass" style={{ marginTop: 18, padding: 16, borderRadius: 10, border: "1px solid var(--accent)" }}>
          <strong style={{ fontSize: "var(--fs-body)", color: "var(--text-primary)" }}>You've Used Your {FREE_ANSWERS} Free Answers This Month</strong>
          <p style={{ ...body, margin: "6px 0 12px" }}>The Ask Your Plan Pass will be {PASS.price} once for 12 months and {PASS.answers} answers. It won't renew on its own.</p>
          {told ? <span role="status" style={body}>Thanks. In this preview, nothing was sent.</span>
            : <button type="button" className="mbtn" style={{ minHeight: 44, padding: "0 18px" }} onClick={() => setTold(true)}>Tell Me When It's Available</button>}
          <div><button type="button" style={link} onClick={() => { localStorage.removeItem(COUNT_KEY); setUsed(0); setTold(false); }}>Preview Only: Reset My Count</button></div>
        </section>
      )}

      <details style={{ ...small, margin: "14px 0" }}>
        <summary style={{ cursor: "pointer" }}>What Is Sent To Google Gemini</summary>
        <p style={{ margin: "6px 0 0" }}>Your question and up to three recent ones with their runs, and from your plan: your age, retirement age, plan-to age, yearly spending, Social Security age and stock share. Then the result AiRA calculated, so it can be explained. Your name, birth date, accounts and addresses are not sent, unless you type them.</p>
      </details>
      <SectionDisclaimer summary="Answers describe your own figures. They are not recommendations.">
        AiRA calculates every number. AI chooses which calculation to run and writes the explanation, and it can misread a question, so check what was run. Discuss any decision with a licensed financial, tax or legal professional.
      </SectionDisclaimer>
    </div>
  );
}

function Turn({ turn, onWrong, nav }) {
  const { result } = turn;
  return (
    <article>
      <p style={{ ...body, color: "var(--text-primary)", fontWeight: 700, margin: "0 0 6px" }}>{turn.question}</p>
      <p style={{ ...body, margin: "0 0 10px", whiteSpace: "pre-wrap" }}>{turn.answer}</p>
      {turn.taxRoom && nav && <button type="button" style={link} onClick={() => nav("scenarios", "roth")}>Open Roth Conversions, Then Choose Tax Room</button>}
      {result && !turn.repeat && (
        <div style={{ border: "1px solid var(--divider)", borderRadius: 10, padding: "12px 14px" }}>
          <div style={small}>What AiRA Ran: {result.title}</div>
          <ul style={{ ...body, margin: "4px 0 10px", paddingLeft: 18 }}>{result.ran.map((r) => <li key={r}>{r}</li>)}</ul>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 28px" }}>
            {result.rows.map(([label, before, after]) => (
              <div key={label}>
                <div style={small}>{label}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: "var(--fs-body)", color: "var(--text-primary)" }}>
                  {before}{after && <> <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> {after}</>}
                </div>
              </div>
            ))}
          </div>
          {result.assumed.map((x) => <div key={x} style={{ ...small, marginTop: 8 }}>Assumed: {x}</div>)}
        </div>
      )}
      {result && !turn.repeat && (
        <div style={{ ...small, display: "flex", flexWrap: "wrap", gap: "0 14px", alignItems: "center" }}>
          <span>{turn.byAi ? "Explained by AI. Numbers by AiRA." : "Written by AiRA. No AI wording."}</span>
          {turn.reported ? <span role="status">Answer returned. Thank you.</span> : <button type="button" style={link} onClick={onWrong}>This Looks Wrong</button>}
        </div>
      )}
    </article>
  );
}
