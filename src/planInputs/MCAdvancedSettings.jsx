import { MC_PATHS, MC_PATHS_LABEL, MC_PATH_MAX, MC_PATH_MIN, SAMPLE_END_YEAR, SAMPLE_START_YEAR, resolveSampleRange } from "../engine/mcSampling";
import { useMemo } from "react";
import { BONDS, INFL, SP500, expectedReturn } from "../engine/expectedReturn.js";
import { AGE_LIMITS } from "../data/ageLimits.js";
import { GK_ADJUST_PCT, GK_BAND_PCT, GK_CEILING_DEFAULT_PCT, GK_FLOOR_DEFAULT_PCT, GK_INFLATION_CAP, GK_LONGEVITY_YEARS } from "../engine/guytonKlinger";
import { effectiveRetireAge } from "../engine/buildWithdrawalWaterfall.js";
import { InfoModal } from "../InfoModal";
// Inputs come from ./inputs, not App.jsx: App imports this component, so reaching
// back for them was a cycle (App -> MCAdvancedSettings -> App).
import { ANumInput, selectAllOnFocus } from "./inputs";

export function MCAdvancedSettings({ p, onAssumptionChange }) {
  const range = resolveSampleRange(p);
  const startYr = Number.isFinite(Number(p?.mcRangeStart)) ? Math.round(Number(p.mcRangeStart)) : SAMPLE_START_YEAR;
  const endYr   = Number.isFinite(Number(p?.mcRangeEnd))   ? Math.round(Number(p.mcRangeEnd))   : SAMPLE_END_YEAR;
  const pathCount = Math.max(MC_PATH_MIN, Math.min(MC_PATH_MAX, Math.round(Number(p?.mcPaths) || MC_PATHS)));

  // Stats for the window actually being sampled. Display-only summary of the
  // SAME arrays the bootstrap draws from — it does not feed the engine, and it
  // is not a second source of truth for any number the engine reports.
  const stat = useMemo(() => {
    const lo = range ? range.start : 0;
    const hi = range ? range.start + range.count - 1 : SP500.length - 1;
    const n = hi - lo + 1;
    const mean = (arr) => {
      let s = 0;
      for (let i = lo; i <= hi; i++) s += arr[i];
      return s / n;
    };
    const worst = (arr) => {
      let w = Infinity;
      for (let i = lo; i <= hi; i++) w = Math.min(w, arr[i]);
      return w;
    };
    return {
      n, years: `${SAMPLE_START_YEAR + lo}–${SAMPLE_START_YEAR + hi}`,
      eq: mean(SP500), bond: mean(BONDS), infl: mean(INFL), worst: worst(SP500),
    };
  }, [range]);

  const set = (k, v) => onAssumptionChange && onAssumptionChange(k, v);
  const setRange = (which, raw) => {
    const v = Math.round(Number(raw));
    if (!Number.isFinite(v)) return;
    if (which === "start") set("mcRangeStart", Math.max(SAMPLE_START_YEAR, Math.min(v, endYr - 1)));
    else set("mcRangeEnd", Math.min(SAMPLE_END_YEAR, Math.max(v, startYr + 1)));
  };

  const sec = { background: "var(--row-highlight)", border: "1px solid var(--tint-white-08)", borderRadius: 9, padding: 14, marginBottom: 12 };
  const secHead = { fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-faint)", marginBottom: 10 };
  const row = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 10, flexWrap: "wrap" };
  const lbl = { fontSize: "var(--fs-label)", color: "var(--text-secondary)", fontWeight: 700 };
  const help = { fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.55, marginTop: -4, marginBottom: 10 };
  const link = { color: "var(--accent-teal)", textDecoration: "underline" };
  const kv = { display: "flex", justifyContent: "space-between", fontSize: "var(--fs-small)", marginBottom: 4 };
  const isDefaultRange = startYr === SAMPLE_START_YEAR && endYr === SAMPLE_END_YEAR;
  const isDefaultPaths = pathCount === MC_PATHS;

  return (
    <InfoModal title="Monte Carlo — Advanced Settings" accent="var(--accent-teal)" maxWidth={640} bodyMaxHeight="64vh"
      trigger={
        <button type="button"
          style={{ padding: "5px 12px", fontSize: "var(--fs-small)", borderRadius: 7, cursor: "pointer",
            border: "1px solid var(--card-border)", background: "transparent", color: "var(--text-secondary)",
            fontWeight: 700, whiteSpace: "nowrap" }}>
          Advanced Settings
        </button>
      }
    >
      {/* Simulations */}
      <div style={sec}>
        <div style={secHead}>Simulations</div>
        <div style={row}>
          <span style={lbl}>Simulated paths per run</span>
          <ANumInput value={pathCount} onSet={(v) => set("mcPaths", Math.max(MC_PATH_MIN, Math.min(MC_PATH_MAX, Math.round(v))))}
                     min={MC_PATH_MIN} max={MC_PATH_MAX} step={500} />
        </div>
        <div style={help}>
          Each path replays your whole plan against a different sequence of historical market years.
          More paths steady the success rate and the percentile bands; fewer finish faster. Default {MC_PATHS_LABEL}.
          {!isDefaultPaths ? ` Currently ${pathCount.toLocaleString()} — re-run Monte Carlo to apply.` : ""}
        </div>
      </div>

      {/* Historical sampling range — the competitor's marquee control */}
      <div style={sec}>
        <div style={secHead}>Historical Range To Sample</div>
        <div style={row}>
          <span style={lbl}>From</span>
          <ANumInput value={startYr} onSet={(v) => setRange("start", v)} min={SAMPLE_START_YEAR} max={SAMPLE_END_YEAR - 1} step={1} plain />
        </div>
        <div style={row}>
          <span style={lbl}>Through</span>
          <ANumInput value={endYr} onSet={(v) => setRange("end", v)} min={SAMPLE_START_YEAR + 1} max={SAMPLE_END_YEAR} step={1} plain />
        </div>
        <div style={help}>
          The engine bootstraps whole calendar years — stocks, bonds and inflation drawn together from the
          same year — so narrowing this window changes which markets your plan is tested against. Sample
          1928–{SAMPLE_END_YEAR} for every kind of history including the Depression and the 1970s stagflation,
          or a later window to test only the modern era.
          {!isDefaultRange ? " Re-run Monte Carlo to apply." : ""}
        </div>
        <div style={{ borderTop: "1px solid var(--tint-white-08)", paddingTop: 10 }}>
          <div style={{ ...kv, fontWeight: 700, color: "var(--text-secondary)" }}>
            <span>{isDefaultRange ? "Sampling full history" : "Sampling a narrowed window"}</span>
            <span style={{ fontFamily: "var(--font-mono)" }}>{stat.years} · {stat.n} yrs</span>
          </div>
          <div style={kv}><span style={{ color: "var(--text-muted)" }}>Average equity year</span><span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{(stat.eq * 100).toFixed(2)}%</span></div>
          <div style={kv}><span style={{ color: "var(--text-muted)" }}>Average bond year</span><span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{(stat.bond * 100).toFixed(2)}%</span></div>
          <div style={kv}><span style={{ color: "var(--text-muted)" }}>Average inflation</span><span style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>{(stat.infl * 100).toFixed(2)}%</span></div>
          <div style={kv}><span style={{ color: "var(--text-muted)" }}>Worst equity year in window</span><span style={{ fontFamily: "var(--font-mono)", color: "#f87171" }}>{(stat.worst * 100).toFixed(2)}%</span></div>
        </div>
        {!isDefaultRange && (
          <button type="button" onClick={() => { set("mcRangeStart", SAMPLE_START_YEAR); set("mcRangeEnd", SAMPLE_END_YEAR); }}
            style={{ marginTop: 10, padding: "4px 10px", fontSize: "var(--fs-small)", borderRadius: 6, cursor: "pointer",
              border: "1px solid var(--card-border)", background: "transparent", color: "var(--accent-teal)", fontWeight: 700 }}>
            Reset to full history ({SAMPLE_START_YEAR}–{SAMPLE_END_YEAR})
          </button>
        )}
      </div>

      {/* Return & cost assumptions — moved out of Profile's "Monte Carlo Model
          Parameters" card, which was a second copy of the sidebar's Macro &
          Sensitivity card. Trimmed to the four that actually change a
          projection's shape: inflation, the cash rate, the SS COLA, and the
          equity glide. Deliberately NOT here: the two portfolio targets
          (earlyRetireTarget / portfolioGoal) — those are GOALS, not model
          parameters, so they stay in Profile where the rest of the plan lives. */}
      <div style={sec}>
        <div style={secHead}>Return &amp; Cost Assumptions</div>
        <div style={row}>
          <span style={lbl}>Inflation (CPI)</span>
          <ANumInput value={p.inf ?? 2.5} onSet={(v) => set("inf", v)} min={0} max={15} step={0.1} suffix="%" />
        </div>
        <div style={help}>
          Grows spending, tax brackets and dated expenses in the Withdrawal Plan, and converts results to
          today's dollars. Monte Carlo spending follows the inflation of the historical years each path draws.
          Social Security uses its own rate, below.{" "}
          <a href="https://www.bls.gov/news.release/cpi.nr0.htm" target="_blank" rel="noopener noreferrer" style={link}>Latest CPI release (BLS)</a>
        </div>
        <div style={row}>
          <span style={lbl}>Cash return</span>
          <ANumInput value={p.cashRealReturn ?? 3.0} onSet={(v) => set("cashRealReturn", v)} min={0} max={8} step={0.1} suffix="%" />
        </div>
        <div style={help}>
          What the cash bucket earns (HYSA, SGOV, money market) — in the Monte Carlo and the Withdrawal Plan alike.
        </div>
        <div style={row}>
          <span style={lbl}>SS COLA / yr</span>
          <ANumInput value={p.ssCola ?? 2.4} onSet={(v) => set("ssCola", v)} min={0} max={6} step={0.1} suffix="%" />
        </div>
        <div style={help}>
          Annual Social Security cost-of-living adjustment. Applies from your claim age, not from retirement.{" "}
          <a href="https://www.ssa.gov/OACT/COLA/colaseries.html" target="_blank" rel="noopener noreferrer" style={link}>COLA history by year (SSA)</a>
        </div>
        <div style={{ borderTop: "1px solid var(--tint-white-08)", paddingTop: 10, marginTop: 4 }}>
          <div style={{ ...row, marginBottom: 6 }}>
            <span style={lbl}>Equity glide</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ANumInput value={p.preRetireEq ?? 91} onSet={(v) => set("preRetireEq", v)} min={50} max={100} step={1} suffix="%" />
              <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-label)" }}>→</span>
              <ANumInput value={p.postRetireEq ?? 70} onSet={(v) => set("postRetireEq", v)} min={30} max={100} step={1} suffix="%" />
            </span>
          </div>
          <div style={row}>
            <span style={{ ...lbl, fontWeight: 400, color: "var(--text-muted)" }}>Switch to the second mix at age</span>
            <input
              type="number"
              value={p.glidepathSwitchAge ?? ""}
              placeholder={`${p.retireAge ?? ""}`}
              min={AGE_LIMITS.retire.min}
              max={AGE_LIMITS.retire.max}
              onChange={(e) => set("glidepathSwitchAge", e.target.value ? parseInt(e.target.value, 10) : null)}
              onFocus={selectAllOnFocus}
              style={{ width: 84, background: "var(--row-highlight)", border: "1px solid var(--card-border)", color: "var(--text-primary)", borderRadius: 6, padding: "3px 8px", fontSize: "var(--fs-label)", fontFamily: "var(--font-mono)" }}
            />
          </div>
          <div style={help}>
            Stock share while saving → stock share once retired, and the age you shift. The second number is your
            sequence-of-returns dial: raising it lifts the median outcome but widens the downside, so the success
            rate can fall even as the median rises. Both set the average return AND the volatility. Blank switch age
            = shift at retirement (age {p.retireAge}).
            {" "}Blended expected returns: {expectedReturn(p.preRetireEq ?? 91).toFixed(1)}% before, {expectedReturn(p.postRetireEq ?? 70).toFixed(1)}% after.
          </div>
        </div>
      </div>

      {/* Spending guardrails — moved here from the Profile spending card */}
      <div style={sec}>
        <div style={secHead}>Spending Guardrails</div>
        <div style={row}>
          <span style={lbl}>Floor — % of core spend</span>
          <ANumInput value={p.gkFloorPct ?? GK_FLOOR_DEFAULT_PCT} onSet={(v) => set("gkFloorPct", v)} min={50} max={95} step={5} suffix="%" />
        </div>
        <div style={row}>
          <span style={lbl}>Ceiling — % of core spend</span>
          <ANumInput value={p.gkCeilingPct ?? GK_CEILING_DEFAULT_PCT} onSet={(v) => set("gkCeilingPct", v)} min={105} max={200} step={5} suffix="%" />
        </div>
        <div style={help}>
          The hard floor and cap on real spending, applied after every Guyton-Klinger adjustment: spending
          will never fall below the floor even after repeated cuts, nor rise above the ceiling after repeated raises.
          These apply to the GK-family strategies (Guyton-Klinger, Risk, Kitces) and the Smart waterfall.
        </div>
        {/* Read-only: the published method, cited from the engine's own constants
            so the sentence cannot drift from the arithmetic. */}
        <div style={{ borderTop: "1px solid var(--tint-white-08)", paddingTop: 10, fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>Guyton-Klinger rules in force (fixed by the method)</div>
          <div>Withdrawal rate {Math.round(GK_BAND_PCT * 100)}% above the initial rate → cut spending {Math.round(GK_ADJUST_PCT * 100)}%.</div>
          <div>Withdrawal rate {Math.round(GK_BAND_PCT * 100)}% below the initial rate → raise spending {Math.round(GK_ADJUST_PCT * 100)}%.</div>
          <div>No cut when {GK_LONGEVITY_YEARS} years or fewer remain to your plan age.</div>
          <div>Inflation pass-through applied only after a positive-return year, capped at {Math.round(GK_INFLATION_CAP * 100)}%/yr.</div>
        </div>
      </div>

      {/* What the run costs, stated plainly — the honest version of the
          reference design's "29 yr plan / 127 simulations" badge. */}
      <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", lineHeight: 1.6 }}>
        Plan horizon {Math.max(0, (p.endAge || 0) - effectiveRetireAge(p.retireAge, p.currentAge))} yrs ·
        {" "}{pathCount.toLocaleString()} paths × {stat.n}-year sampling window ({stat.years}) ·
        both applied on the next run.
      </div>
    </InfoModal>
  );
}
