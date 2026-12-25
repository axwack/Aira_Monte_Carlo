import React, { useContext, useEffect, useRef, useState } from "react";
import Outcome from "../Outcome";
import { NavContext } from "../NavContext";
import { SectionDisclaimer } from "../report/SectionDisclaimer.jsx";
import { AiOutputNotice, generatePlanWording } from "../ai/ai-analysis.js";
import { checkWording } from "../ai/aiRequests.js";
import { REVIEW_PATHS, checkInputs, describeReview, reviewPlan, whereYouStand } from "./planReview.js";

const SIZE = { large: "Large Change", small: "Small Change", same: "About The Same" };
const h2 = { fontSize: "var(--fs-h2)", fontWeight: 700, color: "var(--text-primary)", margin: "0 0 8px" };
const body = { fontSize: "var(--fs-body)", color: "var(--text-secondary)", lineHeight: 1.65, margin: "0 0 8px" };
const small = { fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.55 };
const link = { background: "none", border: 0, padding: 0, font: "inherit", color: "var(--accent)", textDecoration: "underline", cursor: "pointer" };
const primary = (off) => ({ padding: "10px 20px", borderRadius: 8, border: "none", background: off ? "var(--row-highlight)" : "var(--accent)", color: off ? "var(--text-muted)" : "var(--bg-base)", fontSize: "var(--fs-body)", fontWeight: 700, cursor: off ? "default" : "pointer" });

// The last review, so leaving the tab and coming back does not run it again.
let last = { sig: null, review: null };

/**
 * "Your Plan in Plain English". The reader confirms the inputs, AiRA runs the
 * changes, and the page says what each one does. No AI writes anything a user
 * sees; `ownerPreview` lets the site owner compare an AI wording side by side.
 */
export default function PlanReview({ params, mc, stale, onRun, simulate, lifetimeTax, steps, ownerPreview, aiKey }) {
  const nav = useContext(NavContext);
  const sig = JSON.stringify(params);
  const [review, setReview] = useState(last.sig === sig ? last.review : null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [ruledOut, setRuledOut] = useState([]);
  const live = useRef(sig);
  live.current = sig;
  useEffect(() => { setReview(last.sig === sig ? last.review : null); setProgress(null); return () => { live.current = null; }; }, [sig]);

  if (!mc || stale) {
    return (
      <div className="chart-card" style={{ ...body, textAlign: "center", padding: 40 }}>
        <p style={body}>{mc ? "Your plan has changed since the last run." : "Run your plan once to see it in plain English."}</p>
        {onRun && <button type="button" onClick={onRun} style={primary(false)}>Run Monte Carlo</button>}
      </div>
    );
  }

  const run = async () => {
    setError(null);
    setProgress(0);
    try {
      const r = await reviewPlan({ params, simulate, lifetimeTax, onProgress: (p) => { if (live.current === sig) setProgress(p); } });
      if (live.current !== sig) return; // the plan changed while this ran
      last = { sig, review: r };
      setReview(r);
    } catch (e) {
      console.error("[plan review]", e);
      if (live.current === sig) setError("AiRA could not finish the comparison. Your plan is unchanged. Try again.");
    }
    if (live.current === sig) setProgress(null);
  };

  const inputs = checkInputs(params, steps);
  const flagged = inputs.filter((r) => r.flag).length;
  const told = review && describeReview(review, params);
  const shown = review ? review.changes.filter((c) => !ruledOut.includes(c.id)) : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="chart-card" aria-label="What AiRA assumed">
        <h3 style={h2}>What AiRA Assumed</h3>
        <p style={body}>Is this right? Everything below depends on it.{flagged > 0 && ` ${flagged} ${flagged === 1 ? "item needs" : "items need"} a second look.`}</p>
        <dl style={{ margin: 0 }}>
          {inputs.map((r) => (
            <div key={r.label} style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", padding: "8px 0", borderTop: "1px solid var(--divider)", fontSize: "var(--fs-body)" }}>
              <dt style={{ flex: "1 1 200px", color: "var(--text-muted)" }}>{r.label}</dt>
              <dd style={{ flex: "2 1 260px", margin: 0, color: "var(--text-primary)" }}>
                {r.value}
                {r.flag && <span style={{ display: "block", color: "var(--accent-gold)", fontSize: "var(--fs-small)" }}>Check: {r.flag}</span>}
              </dd>
              {nav && <dd style={{ margin: 0 }}><button type="button" style={link} aria-label={`Change ${r.label}`} onClick={() => nav("assumptions", null, r.step)}>Change</button></dd>}
            </div>
          ))}
        </dl>
        {!review && (
          <div style={{ marginTop: 14 }}>
            <button type="button" onClick={run} disabled={progress !== null} style={primary(progress !== null)}>
              {progress === null ? "Yes, This Looks Right" : `Testing Changes… ${Math.round(progress * 100)}%`}
            </button>
            {error && <p role="alert" style={{ ...body, color: "var(--negative)", marginTop: 8 }}>{error}</p>}
          </div>
        )}
      </section>

      {review && (
        <>
          <section className="chart-card" aria-label="Where you stand">
            <h3 style={h2}>Where You Stand</h3>
            <div style={{ marginBottom: 8 }}><Outcome rate={mc.rate} /></div>
            {whereYouStand(mc, params).map((t) => <p key={t} style={body}>{t}</p>)}
            {told.text.spendable && <p style={body}>{told.text.spendable}</p>}
            {nav && <button type="button" style={{ ...link, fontSize: "var(--fs-body)" }} onClick={() => nav("montecarlo")}>See The Forecast</button>}
          </section>

          <section className="chart-card" aria-label="What moves your plan">
            <h3 style={h2}>What Moves Your Plan</h3>
            <p style={body}>
              Each change is tested on its own. Effects do not add up.
              {review.byBalance && " Your success rate barely moves, so sizes here are based on the typical ending balance."}
            </p>
            {shown.map((c) => (
              <div key={c.id} style={{ borderTop: "1px solid var(--divider)", padding: "12px 0" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "baseline" }}>
                  <strong style={{ fontSize: "var(--fs-body)", color: "var(--text-primary)" }}>{c.label}</strong>
                  <span style={small}>{SIZE[c.size]}</span>
                  <button type="button" style={{ ...link, ...small, marginLeft: "auto" }} aria-label={`Not an option for me: ${c.label}`} onClick={() => setRuledOut((x) => [...x, c.id])}>Not An Option For Me</button>
                </div>
                <BeforeAfter before={review.base} after={c.after} />
                <p style={{ ...body, margin: 0 }}>{c.why}</p>
              </div>
            ))}
            {ruledOut.length > 0 && <button type="button" style={{ ...link, ...small }} onClick={() => setRuledOut([])}>Show {ruledOut.length} Hidden</button>}
          </section>

          <section className="chart-card" aria-label="Your biggest risk">
            <h3 style={h2}>Your Biggest Risk</h3>
            {review.risk ? (
              <>
                <strong style={{ fontSize: "var(--fs-body)", color: "var(--text-primary)" }}>{review.risk.label}</strong> <span style={small}>{SIZE[review.risk.size]}</span>
                <BeforeAfter before={review.base} after={review.risk.after} />
                <p style={body}>{review.risk.why}</p>
              </>
            ) : <p style={body}>None of the five risks AiRA tested changes your plan much on its own.</p>}
            {nav && <p style={{ ...body, margin: 0 }}>
              Test a market crash or long-term care in <button type="button" style={link} onClick={() => nav("scenarios", "stress")}>Stress Test</button>, or see your to-do list in the <button type="button" style={link} onClick={() => nav("actionplan")}>Action Plan</button>.
            </p>}
          </section>

          {ownerPreview && <OwnerWording key={sig} told={told} aiKey={aiKey} />}

          <p style={{ ...small, margin: 0 }}>
            These comparisons use {REVIEW_PATHS} simulated markets each, so the starting success rate can differ slightly from the one at the top of the page. Lifetime tax is in future dollars.
          </p>
        </>
      )}
      <SectionDisclaimer summary="This describes your own figures. It is not a recommendation.">
        Results come from a model and the inputs above, not a prediction. Discuss any decision with a licensed financial, tax, or legal professional who knows your full circumstances.
      </SectionDisclaimer>
    </div>
  );
}

const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const pct = (n) => `${(n * 100).toFixed(1)}%`;

function BeforeAfter({ before, after }) {
  const rows = [["Success Rate", pct(before.rate), pct(after.rate)], ["Typical Ending Balance, Today's Dollars", usd(before.end), usd(after.end)]];
  if (after.tax !== null && before.tax !== null) rows.push(["Lifetime Tax", usd(before.tax), usd(after.tax)]);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 28px", margin: "8px 0" }}>
      {rows.map(([label, a, b]) => (
        <div key={label}>
          <div style={small}>{label}</div>
          <div style={{ fontFamily: "var(--font-mono)", fontSize: "var(--fs-body)", color: "var(--text-primary)" }}>{a} <span aria-hidden="true">→</span><span className="sr-only"> changes to </span> {b}</div>
        </div>
      ))}
    </div>
  );
}

/** Owner only. The AI wording ships to users only after it beats the standard one. */
function OwnerWording({ told, aiKey }) {
  const [state, setState] = useState({});
  const ask = async () => {
    setState({ busy: true });
    try {
      const raw = await generatePlanWording(aiKey, Object.values(told.items));
      const text = checkWording(raw, told.vars);
      setState(text ? { text } : { error: "The AI broke a wording rule, so AiRA would keep the standard wording.", raw });
    } catch (e) { setState({ error: e.message }); }
  };
  return (
    <section className="chart-card" aria-label="Owner preview">
      <h3 style={h2}>Owner Preview: AI Wording</h3>
      <p style={body}>Only you can see this. Check every reason, direction and year against the standard wording.</p>
      <button type="button" onClick={ask} disabled={state.busy} style={primary(state.busy)}>{state.busy ? "Writing…" : "Write AI Version"}</button>
      {state.error && <p role="alert" style={{ ...body, marginTop: 8 }}>{state.error}</p>}
      {state.raw && <p style={{ ...small, whiteSpace: "pre-wrap" }}>{state.raw}</p>}
      {state.text && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 12 }}>
          <div style={{ flex: "1 1 280px" }}><strong style={small}>Standard</strong>{Object.values(told.text).map((t) => <p key={t} style={body}>{t}</p>)}</div>
          <div style={{ flex: "1 1 280px" }}><strong style={small}>AI</strong><p style={{ ...body, whiteSpace: "pre-wrap" }}>{state.text}</p><AiOutputNotice /></div>
        </div>
      )}
    </section>
  );
}
