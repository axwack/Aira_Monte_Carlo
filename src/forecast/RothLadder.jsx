// Roth Conversions tab (moved out of App.jsx unchanged). Shared helpers still live in App.jsx and are
// imported from there; this is a circular import, safe because they are only read at render time.
import React, { useState, useEffect, useRef, useMemo } from "react";
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from "recharts";
import { ABOUT_FEATURES } from "../about.js";
import { buildConversionPlan, buildConversionLadder, buildWaterfallComparison } from "../engine/rothConversionPlan.js";
import { maxConversionUnder } from "./maxConversionUnder.js";
import { saiIncreaseFromConversion, SAI_2027_28 } from "./fafsaSai.js";
import CollegeAidPanel, { PaidBadge } from "./CollegeAidPanel";
import CollegePreview from "./CollegePreview";
import HelpPage from "../HelpPage";
import { spouseAgeAt } from "../engine/ages.js";
import { expandAccountBuckets } from "../engine/buckets.js";
import { formulaFor } from "../provenance.js";
import { useCollegeAccess } from "../billing/featureAccess.js";
import {
  fmtDollar, getStandardDeduction, getIrmaaCeiling, PillTab, INFO_ACCENT, collegeDeps, CURRENT_YEAR, TAX_BASE_YEAR,
  FED_BRACKETS_2026_MFJ, FED_BRACKETS_2026_SINGLE, idxB, calcYearTax, getStateBrackets,
  InfoModal, ModalP, Em, ModalNote, ThInfo, Tip, selectAllOnFocus, MONEY_AXIS_WIDTH,
} from "../App";

const RateTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip-box">
      <div style={{ color: "var(--text-muted)", marginBottom: 3 }}>Age {label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, marginBottom: 1 }}>
          <span style={{ color: "var(--text-secondary)" }}>{p.name}: </span>
          {(p.value * 100).toFixed(1)}%
        </div>
      ))}
    </div>
  );
};

const TaxYearTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const get = key => payload.find(p => p.dataKey === key)?.value || 0;
  const oF = get("opt_fed"), oS = get("opt_st"), oI = get("opt_irmaa");
  const cF = get("cur_fed"), cS = get("cur_st"), cI = get("cur_irmaa");
  const oTotal = oF + oS + oI, cTotal = cF + cS + cI;
  const delta = oTotal - cTotal;
  const hasState = oS > 0 || cS > 0;
  const hasIrmaa = oI > 0 || cI > 0;
  const N = v => `$${Math.round(v).toLocaleString()}`;
  const tipRow = (swatch, lbl, optV, curV, note) => (
    <tr key={lbl} style={{ borderBottom: "1px solid var(--tint-white-04)" }}>
      <td style={{ padding: "4px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: swatch, display: "inline-block", flexShrink: 0 }} />
          <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{lbl}</span>
        </div>
      </td>
      <td style={{ padding: "4px 0 4px 12px", textAlign: "right", fontSize: "var(--fs-small)", color: note ? "#374151" : "var(--text-primary)" }}>
        {note ? <em style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)" }}>{note}</em> : N(optV)}
      </td>
      <td style={{ padding: "4px 0 4px 8px", textAlign: "right", fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>
        {note ? "" : N(curV)}
      </td>
    </tr>
  );
  return (
    <div style={{ background: "#0f172a", border: "1px solid var(--tint-white-12)", borderRadius: 8, padding: "10px 14px", minWidth: 280, boxShadow: "0 4px 20px var(--tint-black-60)" }}>
      <div style={{ fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--text-primary)", marginBottom: 8, paddingBottom: 6, borderBottom: "1px solid var(--tint-white-08)" }}>
        Age {label} — Tax Breakdown
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", textAlign: "left", paddingBottom: 4, fontWeight: 400 }}>Type</th>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--chart-4)", textAlign: "right", paddingBottom: 4, fontWeight: 400, paddingLeft: 12 }}>With Conv</th>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", textAlign: "right", paddingBottom: 4, fontWeight: 400, paddingLeft: 8 }}>Without</th>
          </tr>
        </thead>
        <tbody>
          {tipRow("var(--chart-8)", "Federal Income Tax", oF, cF)}
          {hasState && tipRow("var(--chart-3)", "State Income Tax", oS, cS)}
          {hasIrmaa && tipRow("var(--chart-1)", "IRMAA Surcharge", oI, cI)}
          {tipRow("#334155", "FICA (payroll tax)", 0, 0, "not applicable — retired")}
          {tipRow("#334155", "Capital Gains Tax", 0, 0, "not modeled here")}
        </tbody>
        <tfoot>
          <tr style={{ borderTop: "2px solid var(--tint-white-10)" }}>
            <td style={{ paddingTop: 5, fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-primary)" }}>Total</td>
            <td style={{ paddingTop: 5, textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, paddingLeft: 12, color: delta > 0 ? "var(--accent-gold)" : delta < 0 ? "var(--positive)" : "var(--text-secondary)" }}>{N(oTotal)}</td>
            <td style={{ paddingTop: 5, textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, paddingLeft: 8, color: "var(--text-secondary)" }}>{N(cTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

const IncYearTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const get = key => payload.find(p => p.dataKey === key)?.value || 0;
  const oSS = get("opt_ss"), oAb = get("opt_ab"), oRmd = get("opt_rmd"), oConv = get("opt_conv"), oPxs = get("opt_pxs");
  const cSS = get("cur_ss"), cAb = get("cur_ab"), cRmd = get("cur_rmd"), cPxs = get("cur_pxs");
  const oTotal = oSS + oAb + oRmd + oConv + oPxs, cTotal = cSS + cAb + cRmd + cPxs;
  const N = v => `$${Math.round(v).toLocaleString()}`;
  const tipRow = (swatch, lbl, optV, curV) => (optV > 0 || curV > 0) ? (
    <tr key={lbl} style={{ borderBottom: "1px solid var(--tint-white-04)" }}>
      <td style={{ padding: "4px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: swatch, display: "inline-block", flexShrink: 0 }} />
          <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{lbl}</span>
        </div>
      </td>
      <td style={{ padding: "4px 0 4px 12px", textAlign: "right", fontSize: "var(--fs-small)", color: "var(--text-primary)" }}>{N(optV)}</td>
      <td style={{ padding: "4px 0 4px 8px", textAlign: "right", fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{N(curV)}</td>
    </tr>
  ) : null;
  return (
    <div style={{ background: "#0f172a", border: "1px solid var(--tint-white-12)", borderRadius: 8, padding: "10px 14px", minWidth: 280, boxShadow: "0 4px 20px var(--tint-black-60)" }}>
      <div style={{ fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--text-primary)", marginBottom: 8, paddingBottom: 6, borderBottom: "1px solid var(--tint-white-08)" }}>
        Age {label} — Taxable Income Sources
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", textAlign: "left", paddingBottom: 4, fontWeight: 400 }}>Source</th>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--accent-teal)", textAlign: "right", paddingBottom: 4, fontWeight: 400, paddingLeft: 12 }}>With Conv</th>
            <th style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", textAlign: "right", paddingBottom: 4, fontWeight: 400, paddingLeft: 8 }}>Without</th>
          </tr>
        </thead>
        <tbody>
          {tipRow("var(--accent-teal)", "Social Security (85%)", oSS, cSS)}
          {tipRow("var(--accent-gold)", "Annuity / Benefit", oAb, cAb)}
          {tipRow("var(--accent-purple)", "Required Min. Dist.", oRmd, cRmd)}
          {tipRow("var(--chart-2)", "Pretax Withdrawal", oPxs, cPxs)}
          {tipRow("var(--positive)", "Roth Conversion", oConv, 0)}
        </tbody>
        <tfoot>
          <tr style={{ borderTop: "2px solid var(--tint-white-10)" }}>
            <td style={{ paddingTop: 5, fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-primary)" }}>Total Taxable</td>
            <td style={{ paddingTop: 5, textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--accent-teal)", paddingLeft: 12 }}>{N(oTotal)}</td>
            <td style={{ paddingTop: 5, textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--text-secondary)", paddingLeft: 8 }}>{N(cTotal)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

//#C0479
const PROFILE_TO_ROTHMODE = {
  off: "no_convert",
  irmaa: "irmaa_safe",
  //#C0480
  "10": "fill_10", "12": "fill_12", "22": "fill_22", "24": "fill_24",
  "32": "fill_32", "35": "fill_35", "37": "fill_37",
  fill_10: "fill_10", fill_12: "fill_12", fill_22: "fill_22", fill_24: "fill_24",
  fill_32: "fill_32", fill_35: "fill_35", fill_37: "fill_37",
};

const ROTHMODE_TO_PROFILE = {
  no_convert: "off",
  irmaa_safe: "irmaa",
  fill_10: "fill_10", fill_12: "fill_12", fill_22: "fill_22", fill_24: "fill_24",
  fill_32: "fill_32", fill_35: "fill_35", fill_37: "fill_37",
};

/**
 * One line on the Conversion Plan view. The reasons and every year open in a window.
 * `rows` are the chart's own rows: plan.recommendedSchedule stops at today's balance and leaves out growth.
 */
function LifetimePlan({ plan, rows }) {
  const years = rows.filter((r) => r.yr >= CURRENT_YEAR).map((r) => ({ year: r.yr, age: r.age, amount: Math.round(r.conv) })), first = years[0];
  const total = years.reduce((sum, y) => sum + y.amount, 0);
  const why = plan.reasons || {};
  // The first conversion can come after the first retirement year (a year pinned to $0), so use its own amount, not plan.headroomYear0.
  const reasons = !first ? [] : [
    why.headroomTooSmall && first.amount < 0.2 * plan.totalTraditional && `The room to convert in ${first.year} (${fmtDollar(first.amount)}) is less than 20% of your Traditional balance (${fmtDollar(plan.totalTraditional)}). Converting it all at once would push you into much higher brackets.`,
    why.cannotPayTaxFromCash && `Your cash and taxable savings alone can't cover the tax on the ${first.year} conversion.`,
    why.rmdBracketIncrease && `Without conversions, required withdrawals (RMDs) at age ${plan.rmdAge} would push you into a higher bracket.`,
  ].filter(Boolean);
  const cell = { padding: "6px 0", borderBottom: "1px solid var(--divider)", textAlign: "right" };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "baseline", justifyContent: "space-between", marginTop: 8, fontSize: "var(--fs-body)", color: "var(--text-secondary)" }}>
      {!first ? <span>No conversions are planned, so there is no schedule to show. Pick a Bracket Fill strategy above to see one.</span> : (
        <>
          <span><strong style={{ color: "var(--text-primary)" }}>Lifetime Plan:</strong> convert {fmtDollar(total)} over {years.length} year{years.length === 1 ? "" : "s"} (ages {first.age} to {years[years.length - 1].age}), starting with {fmtDollar(first.amount)} in {first.year}.</span>
          <InfoModal title="Recommended Conversion Schedule" maxWidth={560} bodyMaxHeight="60vh" closeLabel="Close"
            trigger={<span style={{ color: "var(--accent)", textDecoration: "underline", textUnderlineOffset: 3 }}>See The Schedule</span>}>
            {reasons.length > 0 && <>
              <ModalP>Spreading conversions over several years is recommended because:</ModalP>
              <ul style={{ margin: "0 0 14px 18px", padding: 0 }}>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </>}
            <table style={{ width: "100%", borderCollapse: "collapse", color: "var(--text-primary)" }}>
              <thead><tr>{["Year", "Your Age", "Convert"].map((h, i) => <th key={h} scope="col" style={{ ...cell, fontSize: "var(--fs-label)", color: "var(--text-muted)", textAlign: i ? "right" : "left" }}>{h}</th>)}</tr></thead>
              <tbody>{years.map((y) => (
                <tr key={y.year}><th scope="row" style={{ ...cell, textAlign: "left", fontWeight: 400 }}>{y.year}</th><td style={cell}>{y.age}</td><td style={{ ...cell, fontFamily: "var(--font-mono)" }}>{fmtDollar(y.amount)}</td></tr>
              ))}</tbody>
              <tfoot><tr><th scope="row" colSpan={2} style={{ ...cell, textAlign: "left" }}>Total Through Age {years[years.length - 1].age}</th><td style={{ ...cell, fontFamily: "var(--font-mono)", fontWeight: 700 }}>{fmtDollar(total)}</td></tr></tfoot>
            </table>
            <ModalNote>These are the same amounts as the chart. The total can be more than today's Traditional balance because the money keeps growing. The amounts don't count college aid; see the College tab for {CURRENT_YEAR}.</ModalNote>
          </InfoModal>
        </>
      )}
    </div>
  );
}

export function RothLadder({ params, onSaveConversionOverride, onRemoveConversionOverride, onAssumptionChange }) {

  const [showInputs, setShowInputs] = useState(false);
  const [view, setView] = useState("optimized");
  //#C0482
  const rothMode = PROFILE_TO_ROTHMODE[params?.rothConversionTarget] ?? "fill_22";
  const setRothMode = (mode) => {
    if (onAssumptionChange) onAssumptionChange("rothConversionTarget", ROTHMODE_TO_PROFILE[mode] ?? "fill_22");
  };

  //#C0483
  const currentCalYear = new Date().getFullYear() + 1; //#C0484
  //#C0485
  const savedTR = params?.taxRoom || {};
  const [cyYear,   setCyYear]   = useState(savedTR.year ?? currentCalYear);
  const [cyW2,     setCyW2]     = useState(0);
  const [cySS,     setCySS]     = useState(0);
  const [cyRental, setCyRental] = useState(0);
  const [cyOther,  setCyOther]  = useState(0);
  //#C0486
  const profileCashForTaxes = expandAccountBuckets(params?.accounts || [])
    .filter(a => a.bucket === 1)
    .reduce((s, a) => s + (a.balance || 0), 0);
  const [cySGOVOverride, setCySGOVOverride] = useState(null);
  const cySGOV = cySGOVOverride ?? profileCashForTaxes;
  //#C0487
  const [cyIncomeCap,   setCyIncomeCap]   = useState(0);
  const [cyFafsa,       setCyFafsa]       = useState(savedTR.fafsa ?? false);
  const [cyFamilySize,  setCyFamilySize]  = useState(savedTR.familySize ?? 4);
  //#C0488
  const profileFafsaAssets = (params?.accounts || [])
    .filter((a) => a.category === "cash" || a.category === "taxable")
    .reduce((t, a) => t + (a.balance || 0), 0);
  const [cyFafsaAssetsOverride, setCyFafsaAssets] = useState(savedTR.fafsaAssetsOverride ?? null);
  const cyFafsaAssets = cyFafsaAssetsOverride ?? profileFafsaAssets;
  const [cyBizNW,       setCyBizNW]       = useState(savedTR.bizNW ?? 0);
  const [aidHelpOpen,   setAidHelpOpen]   = useState(false);
  //#C0489
  const { on: collegeOn, until: collegeUntil } = useCollegeAccess();

  //#C0490
  const loadPinIntoCalculator = (pin) => {
    if (!pin) return;
    if (pin.w2     !== undefined) setCyW2(pin.w2);
    if (pin.ss     !== undefined) setCySS(pin.ss);
    if (pin.rental !== undefined) setCyRental(pin.rental);
    if (pin.other  !== undefined) setCyOther(pin.other);
    if (pin.sgov   !== undefined) setCySGOVOverride(pin.sgov === profileCashForTaxes ? null : pin.sgov);
    if (pin.incomeCap !== undefined) setCyIncomeCap(pin.incomeCap);
  };
  useEffect(() => {
    //#C0491
    const draft = params?.taxRoom?.byYear?.[cyYear];
    loadPinIntoCalculator(draft || (params?.conversionOverrides || []).find(o => Number(o.year) === Number(cyYear)));
    //#C0492
    // eslint-disable-next-line
  }, [cyYear, params?.conversionOverrides]);

  //#C0493
  const taxRoomMounted = useRef(false);
  useEffect(() => {
    if (!taxRoomMounted.current) { taxRoomMounted.current = true; return; }
    onAssumptionChange?.("taxRoom", {
      year: cyYear,
      byYear: { ...(params?.taxRoom?.byYear || {}), [cyYear]: { w2: cyW2, ss: cySS, rental: cyRental, other: cyOther, sgov: cySGOVOverride ?? undefined, incomeCap: cyIncomeCap } },
      fafsa: cyFafsa, familySize: cyFamilySize, fafsaAssetsOverride: cyFafsaAssetsOverride, bizNW: cyBizNW,
    });
    // eslint-disable-next-line
  }, [cyYear, cyW2, cySS, cyRental, cyOther, cySGOVOverride, cyIncomeCap, cyFafsa, cyFamilySize, cyFafsaAssetsOverride, cyBizNW]);

  //#C0494
  const ex = useMemo(
    () => buildWaterfallComparison(params ?? {}, rothMode),
    [params, rothMode]
  );

  //#C0495
  const exNoTax = useMemo(
    () => buildWaterfallComparison({ ...(params ?? {}), twoHousehold: true }, rothMode),
    [params, rothMode]
  );

  const {
    opt,
    cur,
    taxD,
    estD,
    leOpt,
    leCur,
    rmdRed,
    isNoTaxState,
    retireYear,
    rmdAge,
    endAge,
    filingStatus,
  } = ex;

  //#C0496
  const convRows = useMemo(
    () => buildConversionLadder(params ?? {}, rothMode).rows,
    [params, rothMode]
  );

  //#C0497
  const conversionPlan = useMemo(
    () => buildConversionPlan(params ?? {}),
    [params]
  );

const state = params.stateOfResidence || "NJ";   //#C0498
const domLabel = isNoTaxState
  ? "No Tax State Move or Out of Country"
  : `${state} Domicile (with tax)`;
  const domColor = isNoTaxState ? "var(--positive)" : "var(--accent-gold)";
  
  const modeLabels = {
      no_convert: "Off",
      fill_10: "Fill 10%",
      fill_12: "Fill 12%",
      fill_22: "Fill 22%",
      fill_24: "Fill 24%",
      fill_32: "Fill 32%",
      fill_35: "Fill 35%",
      fill_37: "Fill 37%",
      irmaa_safe: "IRMAA-Safe",
  };

const modeDescs = {
    no_convert: "No conversions — pretax stays pretax until RMDs force withdrawals.",
    fill_10: "Ultra‑conservative — stay in 10% bracket. Minimal tax, slowest conversion.",
    fill_12: "Conservative — stay in 12% bracket. Low tax, slower conversion.",
    fill_22: "Moderate — fill to top of 22%. IRMAA‑safe. AiRA default.",
    fill_24: "Aggressive — fill to 24%. IRMAA risk at 65 (2‑yr lookback).",
    fill_32: "Very aggressive — fill to 32%. IRMAA and NIIT implications.",
    fill_35: "High income — fill to 35%. Only for large conversions.",
    fill_37: "Maximum — fill to 37%. Rarely optimal; consult CPA.",
    irmaa_safe: "Dynamic — fills 22% normally, auto‑throttles near IRMAA threshold.",
};

  const InputsPanel = () => (
    <div
      style={{
        background: "var(--tint-white-02)",
        border: "1px solid var(--tint-white-08)",
        borderRadius: 8,
        padding: showInputs ? "12px" : "0",
        maxHeight: showInputs ? "600px" : "0",
        overflow: "hidden",
        transition: "all 0.3s ease",
        marginBottom: showInputs ? 10 : 0,
      }}
    >
      {showInputs && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "6px 20px",
            fontSize: "var(--fs-small)",
          }}
        >
          {[
            ["Domicile", domLabel, domColor],
            ["Filing Status", filingStatus === "mfj" ? "MFJ" : "Single", "var(--text-secondary)"],
            ["Bracket Target", modeLabels[rothMode], "var(--accent-teal)"],
            [
              //#C0499
              "Std Deduction (under 65)",
              fmtDollar(getStandardDeduction(64, filingStatus, 1)) +
                " (indexed " + params.inf + "%/yr; higher from 65)",
              "var(--text-secondary)",
            ],
            [
              //#C0500
              "Annuity/Rental",
              (params.ab > 0
                ? fmtDollar(params.ab) + "/yr"
                : "Not set") +
                " (" + (params.abGrowth ?? 3) + "% growth)",
              "var(--text-secondary)",
            ],
            [
              "SS Start",
              "Age " +
                (params.ssAge ?? "—") +
                " / $" +
                (params.ssb || 0).toLocaleString() +
                "/yr",
              "var(--text-secondary)",
            ],
            [
              "Portfolio",
              (() => {
                const accts = params.accounts || [];
                const total = accts.reduce((s, a) => s + (a.balance || 0), 0);
                const pretax = accts
                  .filter((a) => a.category === "pretax")
                  .reduce((s, a) => s + (a.balance || 0), 0);
                const pct = total > 0 ? Math.round((pretax / total) * 100) : 0;
                return (
                  fmtDollar(params.port || 0) +
                  (total > 0 ? ` (${pct}% pre-tax)` : "")
                );
              })(),
              "var(--text-secondary)",
            ],
            ["Growth Assumption", "7% nominal (balance projection)", "var(--text-secondary)"],
            ["IRMAA Guard", "Ages 63-65 auto-throttled to 22%", "var(--accent-gold)"],
            ["FAFSA Guard", "Through 2029 · capped at 12%", "var(--accent-gold)"],
            [
              "Conversion Window",
              "Age " + (params.retireAge || 60) + "–" + (rmdAge - 1) + " (dynamic fill)",
              "var(--accent-teal)",
            ],
            [
              "RMD Start Age",
              rmdAge + " (SECURE Act 2.0)",
              "var(--text-secondary)",
            ],
            [
              "RMD Table",
              "Joint & Last Survivor (Spouse)",
              "var(--text-secondary)",
            ],
          ].map(([k, v, c]) => (
            <div
              key={k}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "3px 0",
                borderBottom: "1px solid var(--tint-white-04)",
              }}
            >
              <span style={{ color: "var(--text-muted)" }}>{k}</span>
              <span
                style={{
                  color: c,
                  fontFamily: "var(--font-mono)",
                  fontWeight: 400,
                }}
              >
                {v}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
  const barData = convRows.map((r) => ({
    yr: r.yr,
    age: r.age,
    conv: r.conv,
    label: r.label,
    "10%": r.conv10 || 0,
    "12%": r.conv12 || 0,
    "22%": r.conv22 || 0,
    "24%": r.conv24 || 0,
    "32%": r.conv32 || 0,
    "35%": r.conv35 || 0,
    "37%": r.conv37 || 0,
  }));
  const taxCompare = opt.rows
    .filter((_, i) => i % 2 === 0 || i < 10)
    .map((r, i) => {
      const c = cur.rows.find((cr) => cr.yr === r.yr);
      return {
        yr: r.yr,
        age: r.age,
        optRate: (r.effR * 100).toFixed(0),
        curRate: c ? (c.effR * 100).toFixed(0) : "0",
        optTax: r.totT,
        curTax: c ? c.totT : 0,
      };
    });
  const rmdYears = opt.rows
    .filter((r) => r.age >= rmdAge && r.age <= (params.endAge || 90))
    .map((r) => {
      const c = cur.rows.find((cr) => cr.yr === r.yr);
      return {
        age: r.age,
        optRmd: r.rmd,
        curRmd: c ? c.rmd : 0,
        optPT: r.pT,
        curPT: c ? c.pT : 0,
      };
    });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: 4 }}>
        {/*#C0501*/}
        <PillTab
          ariaLabel="Roth conversion view"
          size="sm"
          options={[
            ["thisyear", "Tax Room"],
            //#C0502
            ["college", <>College <PaidBadge /></>],
            ["optimized", "Conversion Plan"],
            ["taxes", "Taxes"],
            ["table", "Year-by-Year"],
            ["scenarios", "3-Scenario"],
          ]}
          value={view}
          onChange={setView}
          accentFor={(k) => (k === "thisyear" ? "var(--accent-gold)" : INFO_ACCENT.method)}
        />
        </div>
        <button
          onClick={() => setShowInputs(!showInputs)}
          style={{
            padding: "3px 8px",
            borderRadius: 5,
            border: "1px solid var(--tint-white-10)",
            cursor: "pointer",
            fontSize: "var(--fs-small)",
            fontFamily: "inherit",
            background: "transparent",
            color: "var(--text-muted)",
          }}
        >
          {showInputs ? "▲ Hide" : "▼ Show"} Assumptions
        </button>
      </div>
      <InputsPanel />
      {/* The lifetime bracket-fill plan; College has its own controls and ignores it. */}
      {view !== "college" && (<>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div
          style={{
            fontSize: "var(--fs-small)",
            color: "var(--text-faint)",
            letterSpacing: "0.08em",
          }}
        >
          Bracket Fill Strategy
        </div>
        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>

          {/*#C0503*/}
          <PillTab
            ariaLabel="Bracket fill strategy"
            size="sm"
            options={Object.entries(modeLabels)}
            value={rothMode}
            onChange={setRothMode}
            accentFor={(k) => {
              if (["fill_32", "fill_35", "fill_37"].includes(k)) return "var(--negative)";
              if (k === "fill_24") return "var(--accent-gold)";
              if (["no_convert", "fill_10", "fill_12"].includes(k)) return "var(--positive)";
              return INFO_ACCENT.method;
            }}
          />
        </div>
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", fontStyle: "italic" }}>
          {modeDescs[rothMode]}
        </div>
      </div>
      <div
        style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--fs-small)" }}
      >
        <span
          style={{ width: 8, height: 8, borderRadius: 4, background: domColor }}
        />
        <span style={{ color: domColor, fontWeight: 700 }}>
          Domicile: {domLabel}
        </span>
        <span style={{ color: "var(--text-faint)" }}>
          · {isNoTaxState
            ? "Solo mode (lower spend, no state tax)"
            : `Both in ${params.stateOfResidence || "your state"} (full spend, state tax applies)`}
        </span>
      </div>
      {(() => {
        const _cy = new Date().getFullYear();
        const _pinned   = convRows.filter(r => r.capReason?.startsWith("manual") && r.yr >= _cy).length;
        const _forecast = convRows.filter(r => !r.capReason?.startsWith("manual") && r.yr >= _cy).length;
        const _past     = convRows.filter(r => r.yr < _cy).length;
        return (
          <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginBottom: 6, display: "flex", gap: 16, alignItems: "center" }}>
            <span><strong style={{ color: "var(--accent-gold)" }}>{_pinned} pinned</strong> — anchored to real income data</span>
            <span><strong style={{ color: "var(--accent-teal)" }}>{_forecast} forecasted</strong> — optimizer projection</span>
            {_past > 0 && <span><strong style={{ color: "var(--text-faint)" }}>{_past} past</strong> — historical</span>}
          </div>
        );
      })()}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5,1fr)",
          gap: 8,
        }}
      >
        <div className="met">
          <div className="ml">Conversions</div>
          <div className="mv" style={{ color: "var(--accent-teal)", fontSize: "var(--fs-h1)" }}>
            {convRows.length}
          </div>
          <div className="ms">during plan window</div>
        </div>
        <div className="met" style={{ border: convRows.filter(r => r.capReason?.startsWith("manual")).length > 0 ? "1px solid rgba(244,211,94,0.3)" : undefined }}>
          <div className="ml">Pinned / Forecast</div>
          <div className="mv" style={{ fontSize: "var(--fs-body)" }}>
            <span style={{ color: "var(--accent-gold)" }}>{convRows.filter(r => r.capReason?.startsWith("manual") && r.yr >= new Date().getFullYear()).length}</span>
            <span style={{ color: "var(--text-faint)" }}> / </span>
            <span style={{ color: "var(--accent-teal)" }}>{convRows.filter(r => !r.capReason?.startsWith("manual") && r.yr >= new Date().getFullYear()).length}</span>
          </div>
          <div className="ms">real anchor vs optimizer</div>
        </div>
        <div className="met">
          <div className="ml">Lifetime Tax Delta</div>
          <div
            className="mv"
            style={{ color: taxD > 0 ? "var(--accent-gold)" : "var(--positive)", fontSize: "var(--fs-h2)" }}
          >
            {taxD > 0 ? "+" : ""}
            {fmtDollar(Math.abs(taxD))}
          </div>
          <div className="ms">
            {taxD > 0 ? "more" : "less"} with conversions
          </div>
        </div>
        <div className="met">
          <div className="ml">RMD Reduction</div>
          <div className="mv" style={{ color: "var(--positive)", fontSize: "var(--fs-h1)" }}>
            {rmdRed}%
          </div>
          <div className="ms">lower forced distributions</div>
        </div>
        <div className="met">
          <div className="ml">Lifetime Eff. Rate</div>
          <div className="mv" style={{ color: "var(--accent-teal)", fontSize: "var(--fs-h2)" }}>
            {(leOpt * 100).toFixed(1)}% vs {(leCur * 100).toFixed(1)}%
          </div>
          <div className="ms">optimized vs current</div>
        </div>
      </div>
      {view === "optimized" && conversionPlan.totalTraditional > 0 && <LifetimePlan plan={conversionPlan} rows={convRows} />}
      </>)}
      {aidHelpOpen && <HelpPage entries={ABOUT_FEATURES} initialId="student-aid-index" onClose={() => setAidHelpOpen(false)} />}
      {view === "college" && (collegeOn ? (
        <CollegeAidPanel
          {...collegeDeps(params)}
          saved={params?.college}
          currentAge={params?.currentAge}
          passUntil={collegeUntil}
          onSave={(v) => onAssumptionChange?.("college", v)}
          lifetimeStart={conversionPlan.recommendedSchedule[0]}
        />
      ) : <CollegePreview onClose={() => setView("thisyear")} />)}
      {view === "thisyear" && (() => {
        const isMFJ   = (params?.filingStatus || "mfj") !== "single";
        const infRate = (params?.inf ?? 2.5) / 100;
        const f       = Math.pow(1 + infRate, Math.max(0, cyYear - TAX_BASE_YEAR));
        const fedBase = isMFJ ? FED_BRACKETS_2026_MFJ : FED_BRACKETS_2026_SINGLE;
        const fB      = idxB(fedBase, f);
        const b12t    = fB.find(b => b.rate === 0.12)?.hi ?? 0;
        const b22t    = fB.find(b => b.rate === 0.22)?.hi ?? 0;
        const b24t    = fB.find(b => b.rate === 0.24)?.hi ?? 0;
        const b32t    = fB.find(b => b.rate === 0.32)?.hi ?? 0;
        const b35t    = fB.find(b => b.rate === 0.35)?.hi ?? 0;
        const b37t    = fB.find(b => b.rate === 0.37)?.hi ?? 0;

        //#C0504
        const fmtN      = (n) => n === 0 ? "$0" : `$${Math.round(n).toLocaleString()}`;
        const cyAge     = (params?.currentAge || 0) + (cyYear - CURRENT_YEAR);
        const cyFiling  = params?.filingStatus || "mfj";
        const nonSS     = cyW2 + cyRental + cyOther;
        const outcome   = (amt) => calcYearTax(
          cyAge, cyYear, 0, cySS, nonSS, 0, amt, params?.twoHousehold || false, infRate,
          cyFiling, params?.stateOfResidence || "NJ", 0, null, spouseAgeAt(params, cyAge)
        );
        const base      = outcome(0);
        const ssTaxable = Math.max(0, base.magi - nonSS);
        const grossInc  = base.magi;
        const stdD      = base.stdDeduction + (base.seniorBonus || 0);
        const taxableBC = base.taxableIncome;
        const stateBr   = getStateBrackets(params?.stateOfResidence || "NJ", isMFJ);   //#C0505

        function convTax(convAmt) {
          if (convAmt <= 0) return { fedInc: 0, stInc: 0, total: 0 };
          const o = outcome(convAmt);
          const fedInc = Math.round(o.fedTax - base.fedTax);
          const stInc  = Math.round(o.stateTax - base.stateTax);
          return { fedInc, stInc, total: fedInc + stInc };
        }

        //#C0506
        const roomTo = (top) => maxConversionUnder((a) => outcome(a).taxableIncome, top, Number.isFinite(top) ? Math.max(0, top) : 10_000_000);
        const room12 = roomTo(b12t);
        const room22 = roomTo(b22t);
        const room24 = roomTo(b24t);
        const room32 = roomTo(b32t);
        const room35 = roomTo(b35t);
        const room37 = roomTo(b37t);
        const tax12 = convTax(room12);
        const tax22 = convTax(room22);
        const tax24 = convTax(room24);
        const tax32 = convTax(room32);
        const tax35 = convTax(room35);
        const tax37 = convTax(room37);

        //#C0507
        const modeHighlight = {
          fill_10: "12%", fill_12: "12%",
          fill_22: "22%", irmaa_safe: "22%",
          fill_24: "24%", fill_32: "32%", fill_35: "35%", fill_37: "37%",
        };
        const targetLabel = modeHighlight[rothMode] ?? "22%";
        const recRoom =
          targetLabel === "12%" ? room12 :
          targetLabel === "24%" ? room24 :
          targetLabel === "32%" ? room32 :
          targetLabel === "35%" ? room35 :
          targetLabel === "37%" ? room37 :
          room22;

        //#C0508
        const limits = [["bracket", `the ${targetLabel} bracket`, recRoom]];
        if (cySGOV > 0) limits.push(["tax", `your Max Tax To Pay (${fmtN(cySGOV)})`, maxConversionUnder((a) => convTax(a).total, cySGOV, recRoom)]);
        if (cyIncomeCap > 0) limits.push(["income", `your ${fmtN(cyIncomeCap)} income (AGI) limit`, maxConversionUnder((a) => outcome(a).magi, cyIncomeCap, recRoom)]);
        //#C0509
        if ((rothMode === "irmaa_safe" || params?.irmaaGuard) && cyAge >= 63) {
          const irmaaLine = getIrmaaCeiling(1, cyFiling, f);
          limits.push(["irmaa", `the IRMAA line (${fmtN(irmaaLine)} MAGI, sets ${cyYear + 2} Medicare premiums)`, maxConversionUnder((a) => outcome(a).magi, irmaaLine, recRoom)]);
        }
        const [bindKey, bindLabel, recConv] = limits.reduce((m, l) => (l[2] < m[2] ? l : m));
        const recTax = convTax(recConv);
        const recOut = outcome(recConv);
        let recNote = recConv > 0
          ? `Limited by ${bindLabel}.`
          : bindKey === "bracket" ? `Already above the ${targetLabel} bracket: no room.` : `No room: income is already at ${bindLabel}.`;
        if (cySGOV <= 0) recNote += " Enter Max Tax To Pay to cap the tax.";

        //#C0510
        const aidYear = `${cyYear + 2}-${String(cyYear + 3).slice(2)}`;
        const aidCost = cyFafsa && recConv > 0
          ? saiIncreaseFromConversion(
              { income: base.magi, fedTaxPaid: base.fedTax, earned: cyW2, mfj: isMFJ, familySize: cyFamilySize, assets: cyFafsaAssets, businessNetWorth: cyBizNW },
              recConv, recOut.fedTax - base.fedTax
            )
          : 0;

        const inputStyle = {
          width: "100%", background: "var(--bg-base)", border: "1px solid var(--card-border)",
          color: "var(--text-primary)", borderRadius: 6, padding: "5px 8px", fontSize: "var(--fs-label)",
          fontFamily: "var(--font-mono)", textAlign: "right",
        };
        const rowSep = { borderBottom: "1px solid var(--tint-white-04)", padding: "5px 0" };

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {/*#C0511*/}
            <InfoModal
              title="How Tax Room and the Lifetime Ladder Work Together"
              accent="var(--accent-gold)"
              maxWidth={560}
              trigger={
                <span style={{ fontSize: "var(--fs-small)", color: "var(--accent-gold)", fontWeight: 700 }}>
                  ▸ How Tax Room and the Lifetime Ladder Work Together
                </span>
              }
            >
              <ModalP>
                <Em>Tax Room (this tab)</Em> is grounded in reality — you enter your actual known income
                for the year and get the exact conversion amount to hand your CPA. It reflects what you
                can actually do right now, not a forecast.
              </ModalP>
              <ModalP>
                <Em>Lifetime Ladder (Conversion Plan tab)</Em> projects conversions over every future year.
                For years where you have not saved a real number, it uses the bracket-fill optimizer —
                which does not know about your working income, Cash or Taxable/Brokerage balance, or IRMAA timing.
              </ModalP>
              <ModalNote>
                <Em color="var(--accent-gold)">Press "Save to Lifetime Ladder"</Em> to anchor the current year to your real number.
                The Ladder will then use the optimizer only for future years it does not have a pin for.
                Do this every December to keep the projection grounded year by year — the same way
                Monte Carlo checkpoints anchor the portfolio balance to reality.
              </ModalNote>
            </InfoModal>
            {/*#C0512*/}
            <div className="chart-card">
              <div className="ct">Current Year Conversion Calculator</div>
                <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", fontStyle: "italic", marginBottom: 10 }}>
                    Enter your expected income for {cyYear}, then see how much bracket room remains 
                    for a Roth conversion. Give the recommended number to your CPA by December.
                  </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 20px", fontSize: "var(--fs-label)" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                    <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-body)", fontWeight: 700 }}>Your Income</div>
                    <InfoModal
                      title="What To Enter As Income"
                      accent="var(--accent-gold)"
                      maxWidth={520}
                      trigger={<span style={{ fontSize: "var(--fs-label)", color: "var(--accent-gold)", fontWeight: 700 }}>▸ What To Enter</span>}
                    >
                      <ModalP>
                        <Em>W-2 Wages:</Em> gross yearly wages, not take-home pay. Use the W-2 Box 1 figure (salary minus
                        pre-tax 401(k) and health premiums). Do not subtract income tax, FICA or other withholding.
                        Self-employed: your net profit.
                      </ModalP>
                      <ModalP>
                        <Em>Social Security Benefits Received:</Em> the yearly benefit you are paid (SSA-1099 box 5),
                        not the Social Security tax taken from your pay. Enter 0 if you are not collecting yet.
                      </ModalP>
                      <ModalP>
                        <Em>Rental / Airbnb:</Em> net rental income after expenses and depreciation (Schedule E).
                        <Em> Other Income:</Em> interest, dividends, pensions and anything else taxable.
                      </ModalP>
                    </InfoModal>
                  </div>
                  {[
                    ["Tax Year",          cyYear,   setCyYear,   false, 2026, 2060],
                    ["W-2 Wages (Gross, Box 1)", cyW2, setCyW2,   true],
                    ["Social Security Benefits Received", cySS, setCySS, true],
                    ["Rental / Airbnb",   cyRental, setCyRental, true],
                    ["Other Income",      cyOther,  setCyOther,  true],
                  ].map(([lbl, val, setter, isDollar, mn, mx]) => (
                    <div key={lbl} style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center", ...rowSep }}>
                      <span style={{ color: "var(--text-secondary)" }}>{lbl}</span>
                      <input
                        type="number" value={val}
                        onChange={e => setter(Number(e.target.value) || 0)}
                        onFocus={e => e.target.select()}
                        min={mn ?? 0} max={mx ?? 9999999} step={isDollar ? 1000 : 1}
                        style={inputStyle}
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                    <div style={{ color: "var(--text-primary)", fontSize: "var(--fs-body)", fontWeight: 700 }}>Limits</div>
                    <InfoModal
                      title="How The Limits Work"
                      accent="var(--accent-gold)"
                      maxWidth={520}
                      trigger={<span style={{ fontSize: "var(--fs-label)", color: "var(--accent-gold)", fontWeight: 700 }}>▸ How Limits Work</span>}
                    >
                      <ModalP>
                        The suggested conversion fills your income up to the limits below and stops at whichever one it
                        reaches first. The result line says which limit stopped it.
                      </ModalP>
                      <ModalP>
                        <Em>Stop At Top Of Bracket:</Em> convert until your taxable income reaches the top of this federal
                        bracket, so no dollar is taxed at the next rate. This is the same setting as Bracket Fill Strategy
                        at the top of the Roth conversions tab.
                      </ModalP>
                      <ModalP>
                        <Em>Stop At Income (AGI):</Em> convert until your adjusted gross income, conversion included,
                        reaches this number. Use it to stay under an income line, such as the ACA subsidy cliff, a
                        Medicare (IRMAA) tier or a FAFSA target. Leave it at 0 for no income limit.
                      </ModalP>
                      <ModalP>
                        <Em>Max Tax To Pay:</Em> convert only as much as you can pay the tax on. It starts at your cash.
                      </ModalP>
                    </InfoModal>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center", ...rowSep }}>
                    <span style={{ color: "var(--text-secondary)" }}>Stop At Top Of Bracket</span>
                    <select aria-label="Stop at top of bracket" value={rothMode === "no_convert" || rothMode === "irmaa_safe" ? rothMode : (modeHighlight[rothMode] === "12%" ? "fill_12" : rothMode)}
                      onChange={(e) => setRothMode(e.target.value)} style={{ ...inputStyle, textAlign: "left" }}>
                      {[["fill_12", "12%"], ["fill_22", "22%"], ["fill_24", "24%"], ["fill_32", "32%"], ["fill_35", "35%"], ["fill_37", "37%"], ["irmaa_safe", "IRMAA-Safe"], ["no_convert", "Off"]].map(([k, l]) => (
                        <option key={k} value={k}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center", ...rowSep }}>
                    <span style={{ color: "var(--accent-gold)" }}>Max Tax To Pay (Defaults To Your Cash)</span>
                    <input
                      type="number" value={cySGOV}
                      onChange={e => setCySGOVOverride(Number(e.target.value) || 0)}
                      min={0} step={1000} style={{ ...inputStyle, borderColor: "var(--accent-gold)" }}
                onFocus={selectAllOnFocus}
              />
                  </div>
                  <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
                    {cySGOVOverride != null
                      ? <>Overridden for this analysis · Bucket 1 (Cash) balance is {fmtN(profileCashForTaxes)}{" "}
                          <button
                            onClick={() => setCySGOVOverride(null)}
                            style={{ background: "none", border: "none", color: "var(--accent-teal)", cursor: "pointer", fontSize: "var(--fs-small)", textDecoration: "underline", padding: 0, fontFamily: "inherit" }}
                          >↺ reset to profile</button>
                        </>
                      : <>From Bucket 1 — Cash ({fmtN(profileCashForTaxes)}) — edit to refine for this analysis only.</>}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center", marginTop: 6, ...rowSep }}>
                    <span style={{ color: "var(--text-secondary)" }} title="Adjusted gross income with the conversion included: the income IRMAA, ACA and FAFSA use. 0 means no limit.">
                      Stop At Income (AGI)
                      <span style={{ display: "block", fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{cyIncomeCap > 0 ? "Conversion included" : "0 = No Income Limit"}</span>
                    </span>
                    <input type="number" value={cyIncomeCap} onChange={e => setCyIncomeCap(Number(e.target.value) || 0)}
                      min={0} step={1000} style={inputStyle} onFocus={selectAllOnFocus} />
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: "var(--text-secondary)", cursor: "pointer" }}>
                    <input type="checkbox" checked={cyFafsa} onChange={e => setCyFafsa(e.target.checked)} />
                    Child In College In {aidYear} (FAFSA Uses {cyYear} Income)
                  </label>
                  {cyFafsa && [
                    ["Family Size (Incl. Student)", cyFamilySize, setCyFamilySize, 1],
                    ["Parents' Cash + Investments", cyFafsaAssets, setCyFafsaAssets, 1000],
                    ["Business Net Worth", cyBizNW, setCyBizNW, 1000],
                  ].map(([lbl, val, setter, step]) => (
                    <div key={lbl} style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 8, alignItems: "center", ...rowSep }}>
                      <span style={{ color: "var(--text-secondary)" }}>{lbl}</span>
                      <input type="number" value={val} onChange={e => setter(Number(e.target.value) || 0)}
                        min={0} step={step} style={inputStyle} onFocus={selectAllOnFocus} />
                    </div>
                  ))}
                  {cyFafsa && (
                    <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 4 }}>
                      {cyFafsaAssetsOverride == null
                        ? <>From your profile&apos;s cash and taxable accounts ({fmtN(profileFafsaAssets)}). Edit to override. </>
                        : <>Overridden; your profile&apos;s cash and taxable accounts total {fmtN(profileFafsaAssets)}.{" "}
                            <button type="button" onClick={() => setCyFafsaAssets(null)}
                              style={{ background: "none", border: "none", color: "var(--accent-teal)", cursor: "pointer", fontSize: "var(--fs-small)", textDecoration: "underline", padding: 0, fontFamily: "inherit" }}>
                              Reset To Profile</button>{" "}</>}
                      FAFSA does not count retirement accounts or your home.
                    </div>
                  )}
                  <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
                    Filing: {isMFJ ? "Married Filing Jointly" : "Single"} ·{" "}
                    State: {params?.stateOfResidence || "NJ"}{stateBr ? "" : " (no state tax)"}
                  </div>
                </div>
              </div>
            </div>

            {/*#C0513*/}
            <div className="chart-card">
              <div className="ct">Income Breakdown — Tax Year {cyYear}</div>
              <table className="roth-tbl">
                <tbody>
                  {[
                    ["W-2 wages (gross)",     fmtN(cyW2),      "var(--text-primary)"],
                    ["Social Security (taxable " + (cySS > 0 ? Math.round((ssTaxable / cySS) * 100) : 0) + "%)", fmtN(ssTaxable), "var(--text-primary)"],
                    ["Rental / Airbnb net",   fmtN(cyRental),   "var(--text-primary)"],
                    ["Other income",          fmtN(cyOther),    "var(--text-primary)"],
                    ["Gross income",          fmtN(grossInc),   "var(--accent-teal)"],
                    ["Standard deduction",    `(${fmtN(stdD)})`, "var(--chart-1)"],
                    ["Taxable income before conversion", fmtN(taxableBC), "var(--accent-gold)"],
                  ].map(([lbl, val, col]) => (
                    <tr key={lbl}>
                      <td style={{ color: "var(--text-secondary)" }}>{lbl}</td>
                      <td style={{ color: col, textAlign: "right", fontFamily: "var(--font-mono)" }}>{val}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/*#C0514*/}
            <div className="chart-card">
              <div className="ct">Bracket Headroom — {cyYear} (inflation-indexed)</div>
              <table className="roth-tbl">
                <thead>
                  <tr>
                    <th>Bracket</th>
                    <th>Top of Bracket</th>
                    <th>Headroom</th>
                    <th>Fed Tax Cost</th>
                    <th>State Tax Cost</th>
                    <th>Total Tax Cost</th>
                    <th>Eff Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["12%", b12t, room12, tax12],
                    ["22%", b22t, room22, tax22],
                    ["24%", b24t, room24, tax24],
                    ...( ["32%","35%","37%"].includes(targetLabel) ? [["32%", b32t, room32, tax32]] : []),
                    ...( ["35%","37%"].includes(targetLabel) ? [["35%", b35t, room35, tax35]] : []),
                    ...( ["37%"].includes(targetLabel) ? [["37%", b37t, room37, tax37]] : []),
                  ].map(([bracket, top, room, tax]) => (
                    <tr key={bracket} style={{ background: bracket === targetLabel ? "var(--tint-teal-600-08)" : undefined }}>
                      <td style={{ color: bracket === targetLabel ? "var(--accent-teal)" : "var(--text-secondary)", fontWeight: bracket === targetLabel ? 700 : 400 }}>{bracket}</td>
                      <td style={{ fontFamily: "var(--font-mono)" }}>{fmtN(top)}</td>
                      <td style={{ color: room > 0 ? "var(--text-primary)" : "var(--text-faint)", fontFamily: "var(--font-mono)" }}>{fmtN(room)}</td>
                      <td style={{ color: "var(--chart-1)", fontFamily: "var(--font-mono)" }}>{fmtN(tax.fedInc)}</td>
                      <td style={{ color: stateBr ? "var(--accent-gold)" : "var(--positive)", fontFamily: "var(--font-mono)" }}>{fmtN(tax.stInc)}</td>
                      <td style={{ color: "var(--chart-1)", fontFamily: "var(--font-mono)", fontWeight: 700 }}>{fmtN(tax.total)}</td>
                      <td style={{ color: "var(--text-secondary)", fontFamily: "var(--font-mono)" }}>
                        {room > 0 ? ((tax.total / room) * 100).toFixed(1) + "%" : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/*#C0515*/}
            <div className="chart-card" style={{ border: "1px solid rgba(244,211,94,0.4)", background: "rgba(244,211,94,0.05)" }}>
              <div className="ct" style={{ color: "var(--accent-gold)" }}>Recommended Conversion — {cyYear}</div>
              {(() => {
                const cyTaxFunding = params?.taxFunding || "from_taxable";
                const cyNetRoth = cyTaxFunding === "from_conv"
                  ? Math.max(0, recConv - recTax.total)
                  : recConv;
                const cyFundLabel = cyTaxFunding === "from_conv"
                  ? "From conversion (taxes deducted)"
                  : cyTaxFunding === "outside_cash"
                  ? "Outside cash"
                  : "From taxable / HSA bucket";
                const cyCpaTax = cyTaxFunding === "from_conv"
                  ? `Tax cost is ${fmtN(recTax.total)} — deducted from conversion; ${fmtN(cyNetRoth)} net reaches Roth.`
                  : `Tax cost is ${fmtN(recTax.total)} — pay from ${cyTaxFunding === "outside_cash" ? "outside cash (e.g. SGOV/HYSA)" : "your taxable / HSA bucket"}.`;
                return (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
                      <div className="met" style={{ border: "1px solid rgba(244,211,94,0.3)" }}>
                        <div className="ml">Convert This Amount</div>
                        <div className="mv" style={{ color: "var(--accent-gold)", fontSize: "var(--fs-h1)" }}>{fmtN(recConv)}</div>
                        <div className="ms">pretax → Roth</div>
                      </div>
                      <div className="met" style={{ border: "1px solid var(--tint-red-30)" }}>
                        <div className="ml">Total Tax Cost</div>
                        <div className="mv" style={{ color: "var(--chart-1)", fontSize: "var(--fs-h1)" }}>{fmtN(recTax.total)}</div>
                        <div className="ms">fed {fmtN(recTax.fedInc)} + state {fmtN(recTax.stInc)}</div>
                      </div>
                      <div className="met" style={{ border: "1px solid var(--tint-sky-30)" }}>
                        <div className="ml">Net → Roth</div>
                        <div className="mv" style={{ color: "var(--accent-teal)", fontSize: "var(--fs-h1)" }}>{fmtN(cyNetRoth)}</div>
                        <div className="ms">{cyFundLabel}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", marginBottom: 10, lineHeight: 1.6 }}>
                      Convert {fmtN(recConv)} → income (AGI) {fmtN(recOut.magi)}, tax +{fmtN(recTax.total)},
                      taxable Social Security +{fmtN(Math.max(0, recOut.magi - nonSS - recConv - ssTaxable))}.
                      {cyFafsa && (
                        <> Estimated FAFSA aid cost for {aidYear}: <strong style={{ color: "var(--chart-1)" }}>SAI +{fmtN(aidCost)}</strong>, so
                          up to {fmtN(aidCost)} less need-based aid that year if the school meets full need (federal {SAI_2027_28.awardYear} tables;
                          CSS Profile schools use their own formula).{" "}
                          <button type="button" onClick={() => setAidHelpOpen(true)}
                            style={{ background: "none", border: "none", color: "var(--accent-teal)", cursor: "pointer", fontSize: "inherit", textDecoration: "underline", padding: 0, fontFamily: "inherit" }}>
                            How The Student Aid Index Works</button></>
                      )}
                    </div>
                    <div style={{ background: "var(--bg-warning)", border: "1px solid rgba(244,211,94,0.25)", borderRadius: 8, padding: "10px 14px", fontSize: "var(--fs-label)", color: "var(--accent-gold)", fontWeight: 700 }}>
                      Give this to your CPA: Convert {fmtN(recConv)} from pretax to Roth in {cyYear}. {cyCpaTax}
                    </div>
                  </>
                );
              })()}
              {recNote && (
                <div style={{ marginTop: 8, fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{recNote}</div>
              )}
              {(() => {
                const cyPin = (params?.conversionOverrides || []).find(o => Number(o.year) === cyYear);
                return (
                  <>
                    {cyPin && (
                      <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 8, background: "rgba(167,139,250,0.08)", border: "1px solid var(--tint-violet-400-30)", borderRadius: 8, padding: "8px 12px" }}>
                        <span style={{ fontSize: "var(--fs-label)", color: "var(--accent-purple)", fontWeight: 700, flex: 1 }}>
                          Pinned for {cyYear}: {fmtN(cyPin.amount)}
                        </span>
                        {onRemoveConversionOverride && (
                          <button
                            onClick={() => onRemoveConversionOverride(cyYear)}
                            style={{ background: "var(--tint-red-15)", border: "1px solid var(--tint-red-30)", color: "var(--chart-1)", borderRadius: 5, cursor: "pointer", fontSize: "var(--fs-label)", padding: "3px 10px", fontFamily: "inherit" }}
                          >× Remove pin</button>
                        )}
                      </div>
                    )}
                    {recConv > 0 && onSaveConversionOverride && (
                      <button
                        onClick={() => {
                          onSaveConversionOverride(cyYear, recConv, { w2: cyW2, ss: cySS, rental: cyRental, other: cyOther, sgov: cySGOV, incomeCap: cyIncomeCap });
                          alert(`Saved: Convert ${fmtN(recConv)} in ${cyYear} to your Lifetime Projection ladder.`);
                        }}
                        style={{
                          marginTop: 8, width: "100%", padding: "10px 0",
                          background: "rgba(244,211,94,0.2)", border: "1px solid var(--accent-gold)",
                          color: "var(--accent-gold)", borderRadius: 8, cursor: "pointer",
                          fontSize: "var(--fs-body)", fontWeight: 700, fontFamily: "inherit",
                        }}
                      >
                        {cyPin ? "↺ Update Lifetime Ladder pin" : "→ Save to Lifetime Ladder"}
                      </button>
                    )}
                    {recConv > 0 && onSaveConversionOverride && (
                      <div style={{ marginTop: 6, fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>
                        Saves {fmtN(recConv)} for {cyYear} as a fixed amount. The plan does not re-check your limits, and Monte Carlo ignores saved amounts.
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

          </div>
        );
      })()}

      {view === "optimized" && (
        <>
          <div className="chart-card">
            <div className="ct">
              Conversion Plan · Ages {convRows[0]?.age}–
              {convRows[convRows.length - 1]?.age} · {domLabel}
            </div>
            <ResponsiveContainer width="100%" height={340}>
              <BarChart
                data={barData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="2 4"
                  stroke="var(--row-highlight)"
                />
                <XAxis
                  dataKey="yr"
                  stroke="var(--card-border)"
                  tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                />
                <YAxis
                  stroke="var(--card-border)"
                  tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                  tickFormatter={(v) => fmtDollar(v)}
                  width={MONEY_AXIS_WIDTH}
                />
                <Tooltip content={<Tip />} />
                <Legend wrapperStyle={{ fontSize: "var(--fs-small)" }} formatter={(v) => <span style={{ color: "var(--text-secondary)" }}>{v}</span>} />
                <Bar dataKey="10%" stackId="br" fill="#1d4ed8" name="10%" />
                <Bar dataKey="12%" stackId="br" fill="#0ea5e9" name="12%" />
                <Bar dataKey="22%" stackId="br" fill="var(--accent-teal)" name="22%" />
                <Bar dataKey="24%" stackId="br" fill="var(--accent-gold)" name="24%" radius={[4, 4, 0, 0]} />
                <Bar dataKey="32%" stackId="br" fill="var(--chart-7)" name="32%" radius={[4, 4, 0, 0]} />
                <Bar dataKey="35%" stackId="br" fill="var(--negative)" name="35%" radius={[4, 4, 0, 0]} />
                <Bar dataKey="37%" stackId="br" fill="#991b1b" name="37%" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", margin: "8px 0 4px", display: "flex", gap: 14, flexWrap: "wrap" }}>
              <span><span style={{ color: "var(--accent-gold)" }}>Amber</span> = pinned from Tax Room or manual entry</span>
              <span><span style={{ color: "var(--accent-teal)" }}>Default</span> = optimizer projection</span>
              <span><span style={{ color: "var(--text-faint)" }}>Gray</span> = historical (already past)</span>
              <span style={{ marginLeft: "auto", color: "var(--text-muted)" }}>
                Net→Roth basis:{" "}
                {params?.taxFunding === "from_conv"
                  ? <span style={{ color: "var(--chart-1)" }}>From conversion (Conv − total tax)</span>
                  : params?.taxFunding === "outside_cash"
                  ? <span style={{ color: "var(--positive)" }}>Outside cash (full conversion)</span>
                  : <span style={{ color: "var(--accent-teal)" }}>From taxable bucket (full conversion)</span>}
              </span>
            </div>
            <table className="roth-tbl" style={{ marginTop: 4 }}>
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Age</th>
                  <th>Label</th>
                  <th>Source</th>
                  <ThInfo tip={"Pre-tax IRA/401k balance at the start of this year, before the conversion"}>Pre-Tax (before)</ThInfo>
                  <th>Conversion</th>
                  <th>Fed Tax</th>
                  <th>State Tax</th>
                  <th>Bracket</th>
                  <ThInfo tip={"True marginal rate: Δ(fed+state+IRMAA) / conversion. Compare to BETR to decide convert vs defer."}>True Marg</ThInfo>
                  <th>Eff Rate</th>
                  <th>Net→Roth</th>
                  <ThInfo tip={"Cumulative Roth balance at end of this year (includes growth and withdrawals)"}>Roth Bal</ThInfo>
                </tr>
              </thead>
              <tbody>
                {convRows.map((r) => {
                  const isPast   = r.yr < new Date().getFullYear();
                  const isPinned = !isPast && r.capReason?.startsWith("manual");
                  const rowBg = isPast
                    ? "var(--tint-white-02)"
                    : isPinned
                    ? "rgba(244,211,94,0.07)"
                    : undefined;
                  const sourceLabel = isPast
                    ? <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-small)" }}>Past</span>
                    : isPinned
                    ? <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <span style={{ color: "var(--accent-gold)", fontWeight: 700, fontSize: "var(--fs-small)" }}>Pinned</span>
                        <button
                          onClick={() => {
                            setCyYear(r.yr);
                            loadPinIntoCalculator((params?.conversionOverrides || []).find(o => Number(o.year) === r.yr));
                            setView("thisyear");
                          }}
                          title={`Edit pin for ${r.yr} in calculator`}
                          style={{ background: "rgba(167,139,250,0.15)", border: "1px solid var(--tint-violet-400-30)", color: "var(--accent-purple)", borderRadius: 4, cursor: "pointer", fontSize: "var(--fs-small)", padding: "1px 5px", fontFamily: "inherit", lineHeight: 1.4 }}
                        >Edit</button>
                        {onRemoveConversionOverride && (
                          <button
                            onClick={() => onRemoveConversionOverride(r.yr)}
                            style={{ background: "var(--tint-red-15)", border: "1px solid var(--tint-red-30)", color: "var(--chart-1)", borderRadius: 4, cursor: "pointer", fontSize: "var(--fs-small)", padding: "1px 5px", fontFamily: "inherit", lineHeight: 1.4 }}
                          >×</button>
                        )}
                      </span>
                    : <span style={{ color: "var(--text-faint)", fontSize: "var(--fs-small)" }}>Forecast</span>;
                  return (
                  <tr
                    key={r.yr}
                    className={r.label === "Golden Year ★" ? "gold" : ""}
                    style={{ background: rowBg }}
                  >
                    <td style={{ color: isPast ? "#334155" : undefined }}>{r.yr}</td>
                    <td style={{ color: isPast ? "#334155" : "var(--text-secondary)" }}>{r.age}</td>
                    <td
                      style={{
                        color: isPast ? "#334155" : r.label.includes("Golden") ? "var(--accent-gold)" : "var(--text-secondary)",
                        fontWeight: r.label.includes("Golden") ? 700 : 400,
                      }}
                    >
                      {r.label}
                    </td>
                    <td>{sourceLabel}</td>
                    <td style={{ color: isPast ? "#334155" : "var(--text-muted)" }}>{fmtDollar(r.pTStart || 0)}</td>
                    <td style={{ color: isPast ? "#334155" : isPinned ? "var(--accent-gold)" : "var(--text-primary)", fontWeight: isPinned ? 700 : 400 }}>{fmtDollar(r.conv)}</td>
                    <td style={{ color: isPast ? "#334155" : "var(--chart-1)" }}>{fmtDollar(r.fedT)}</td>
                    <td style={{ color: isPast ? "#334155" : isNoTaxState ? "var(--positive)" : "var(--accent-gold)" }}>
                      {isNoTaxState ? "$0" : fmtDollar(r.stT)}
                    </td>
                    <td
                      style={{
                        color: isPast ? "#334155"
                          : r.bracketUsed === "24%" ? "var(--accent-gold)"
                          : r.bracketUsed === "22%" ? "var(--accent-teal)"
                          : "var(--text-secondary)",
                        fontSize: "var(--fs-small)",
                      }}
                    >
                      {r.bracketUsed}
                    </td>
                    <td
                      style={{
                        color: r.margR >= 0.32
                          ? "var(--negative)"
                          : r.margR >= 0.24
                          ? "var(--accent-gold)"
                          : r.margR >= 0.22
                          ? "var(--accent-teal)"
                          : "var(--positive)",
                        fontWeight: 700,
                      }}
                      title="Δ(fed+state+IRMAA) / conversion"
                    >
                      {((r.margR || 0) * 100).toFixed(1)}%
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>
                      {(r.effR * 100).toFixed(1)}%
                    </td>
                    <td style={{ color: isPast ? "#334155" : "var(--accent-teal)", fontWeight: 700 }}>
                      {fmtDollar(
                        params?.taxFunding === "from_conv"
                          ? Math.max(0, r.conv - r.fedT - (isNoTaxState ? 0 : r.stT))
                          : r.conv
                      )}
                    </td>
                    <td style={{ color: isPast ? "#334155" : "var(--accent-teal)" }} title={`Start of year: ${fmtDollar(r.roStart || 0)} → end of year: ${fmtDollar(r.ro || 0)}`}>
                      {fmtDollar(r.ro || 0)}
                    </td>
                  </tr>
                  );
                })}
                <tr style={{ borderTop: "1px solid var(--tint-white-12)" }}>
                  <td style={{ fontWeight: 700 }} colSpan={4}>
                    Total
                  </td>
                  <td>—</td>
                  <td style={{ fontWeight: 700 }}>{fmtDollar(convRows.reduce((s, r) => s + r.conv, 0))}</td>
                  <td style={{ color: "var(--chart-1)", fontWeight: 700 }}>
                    {fmtDollar(convRows.reduce((s, r) => s + r.fedT, 0))}
                  </td>
                  <td
                    style={{
                      color: isNoTaxState ? "var(--positive)" : "var(--accent-gold)",
                      fontWeight: 700,
                    }}
                  >
                    {isNoTaxState
                      ? "$0"
                      : fmtDollar(convRows.reduce((s, r) => s + r.stT, 0))}
                  </td>
                  <td>—</td>
                  <td>—</td>
                  <td>—</td>
                  <td style={{ color: "var(--accent-teal)", fontWeight: 700 }}>
                    {fmtDollar(
                      convRows.reduce(
                        (s, r) => s + (params?.taxFunding === "from_conv"
                          ? Math.max(0, r.conv - r.fedT - (isNoTaxState ? 0 : r.stT))
                          : r.conv),
                        0
                      )
                    )}
                  </td>
                  <td style={{ color: "var(--accent-teal)", fontWeight: 700 }}
                    title="Final Roth balance at end of conversion window">
                    {fmtDollar(convRows[convRows.length - 1]?.ro || 0)}
                  </td>
                </tr>
              </tbody>
            </table>
            {(() => {
              const orphaned = (params?.conversionOverrides || []).filter(
                o => !convRows.some(r => r.yr === Number(o.year))
              );
              if (!orphaned.length) return null;
              return (
                <div style={{ marginTop: 14, padding: "10px 14px", background: "var(--tint-red-07)", border: "1px solid var(--tint-red-25)", borderRadius: 8 }}>
                  <div style={{ fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--chart-1)", marginBottom: 6 }}>
                    Stale Pins — producing $0 conversion
                  </div>
                  <div style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", marginBottom: 10, lineHeight: 1.6 }}>
                    The pins below exist in your plan but result in <strong style={{ color: "var(--text-primary)" }}>$0 converted</strong> — the pre-tax balance was likely exhausted before that year, or your income already exceeds the bracket ceiling. They have no effect and can be safely removed.
                  </div>
                  {orphaned.map(o => (
                    <div key={o.year} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                      <span style={{ fontSize: "var(--fs-label)", color: "var(--text-secondary)", fontFamily: "var(--font-mono)", flex: 1 }}>
                        {o.year} — pinned at {fmtDollar(Number(o.amount))} → effective: $0
                      </span>
                      {onRemoveConversionOverride && (
                        <button
                          onClick={() => onRemoveConversionOverride(o.year)}
                          style={{ background: "var(--tint-red-15)", border: "1px solid var(--tint-red-30)", color: "var(--chart-1)", borderRadius: 5, cursor: "pointer", fontSize: "var(--fs-small)", padding: "2px 10px", fontFamily: "inherit" }}
                        >× Remove</button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
          <div className="chart-card">
            <div className="ct">
              Projected Account Balances · Pre-Tax vs Roth
            </div>
            <ResponsiveContainer width="100%" height={340}>
              <BarChart
                data={opt.rows.filter((_, i) => i % 2 === 0)}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="2 4"
                  stroke="var(--row-highlight)"
                />
                <XAxis
                  dataKey="age"
                  stroke="var(--card-border)"
                  tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                />
                <YAxis
                  stroke="var(--card-border)"
                  tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                  tickFormatter={(v) => fmtDollar(v)}
                  width={MONEY_AXIS_WIDTH}
                />
                <Tooltip content={<Tip />} />
                <Bar dataKey="pT" name="Pre-Tax" stackId="a" fill="var(--card-border)" />
                <Bar
                  dataKey="ro"
                  name="Roth"
                  stackId="a"
                  fill="var(--positive)"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}
          >
          {/*#C0516*/}
          <div className="met">
              <div className="ml">Savings at Age {params.endAge || 90} — Without</div>
              <div className="mv" style={{ color: "var(--text-secondary)", fontSize: "var(--fs-h2)" }}>
                {fmtDollar(cur.rows[cur.rows.length - 1]?.nw || 0)}
              </div>
              <div className="ms">All buckets: cash + taxable + pre-tax + Roth</div>
            </div>
            <div className="met">
              <div className="ml">Savings at Age {params.endAge || 90} — With Conversions</div>
              <div className="mv" style={{ color: "var(--accent-teal)", fontSize: "var(--fs-h2)" }}>
                {fmtDollar(opt.rows[opt.rows.length - 1]?.nw || 0)}
              </div>
              <div className="ms">All buckets — more than the two bars above</div>
            </div>
          </div>
          {rmdYears.length > 0 && (
            <div className="chart-card">
              <div className="ct">Required minimum distributions (RMDs)</div>
              <div className="ct-sub">IRS Joint &amp; Last Survivor table</div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                  marginBottom: 10,
                }}
              >
                <div className="met">
                  <div className="ml">Lifetime RMDs — Without Conversions</div>
                  <div
                    className="mv"
                    style={{ color: "var(--chart-1)", fontSize: "var(--fs-h2)" }}
                  >
                    {fmtDollar(cur.cRmd)}
                  </div>
                  <div className="ms">{formulaFor("cmp-rmd-without")}</div>
                </div>
                <div className="met">
                  <div className="ml">Lifetime RMDs — With Conversions</div>
                  <div
                    className="mv"
                    style={{ color: "var(--positive)", fontSize: "var(--fs-h2)" }}
                  >
                    {fmtDollar(opt.cRmd)}
                  </div>
                  <div className="ms">{formulaFor("cmp-rmd-with")}</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={340}>
                <BarChart
                  data={rmdYears.filter((_, i) => i % 2 === 0)}
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    stroke="var(--row-highlight)"
                  />
                  <XAxis
                    dataKey="age"
                    stroke="var(--card-border)"
                    tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                  />
                  <YAxis
                    stroke="var(--card-border)"
                    tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }}
                    tickFormatter={(v) => fmtDollar(v)}
                    width={MONEY_AXIS_WIDTH}
                  />
                  <Tooltip content={<Tip />} />
                  <Bar
                    dataKey="curRmd"
                    name="RMD — No Convert"
                    fill="rgba(255,111,122,0.4)"
                  />
                  <Bar
                    dataKey="optRmd"
                    name="RMD — With Convert"
                    fill="rgba(79,216,143,0.5)"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {(() => {
            const g = convRows.find((r) => r.label === "Golden Year ★");
            return g ? (
              <div
                style={{
                  fontSize: "var(--fs-small)",
                  color: "var(--accent)",
                  background: "var(--tint-violet-600-08)",
                  borderRadius: 7,
                  padding: "7px 11px",
                  border: "1px solid rgba(124,58,237,0.2)",
                }}
              >
                ★ Golden year {g.yr} (age {g.age}): last year before Social
                Security begins. Maximum bracket room up to the 24% ceiling.
                Once SS starts, available space compresses — prioritize larger
                conversions here.
              </div>
            ) : null;
          })()}
        </>
      )}
      {view === "taxes" && (() => {
        const optFedTotal  = opt.rows.reduce((s, r) => s + (r.fedT  || 0), 0);
        const optStTotal   = opt.rows.reduce((s, r) => s + (r.stT   || 0), 0);
        const curFedTotal  = cur.rows.reduce((s, r) => s + (r.fedT  || 0), 0);
        const curStTotal   = cur.rows.reduce((s, r) => s + (r.stT   || 0), 0);
        const optAbTotal   = opt.rows.reduce((s, r) => s + (r.abn         || 0), 0);
        const curAbTotal   = cur.rows.reduce((s, r) => s + (r.abn         || 0), 0);
        const optSSTotal   = Math.round(opt.rows.reduce((s, r) => s + (r.ss || 0), 0) * 0.85);
        const curSSTotal   = Math.round(cur.rows.reduce((s, r) => s + (r.ss || 0), 0) * 0.85);
        const optPxsTotal  = opt.rows.reduce((s, r) => s + (r.pretaxSpend  || 0), 0);
        const curPxsTotal  = cur.rows.reduce((s, r) => s + (r.pretaxSpend  || 0), 0);
        const optTotInc    = opt.rows.reduce((s, r) => s + (r.totInc       || 0), 0);
        const curTotInc    = cur.rows.reduce((s, r) => s + (r.totInc       || 0), 0);

        const taxChartData = opt.rows
          .filter(r => r.age >= (params.retireAge || 60) && r.age <= (params.endAge || 90))
          .filter((_, i) => i % 2 === 0 || i < 6)
          .map(r => {
            const c = cur.rows.find(cr => cr.yr === r.yr) || {};
            return {
              age: r.age,
              opt_fed:   r.fedT   || 0,
              opt_st:    r.stT    || 0,
              opt_irmaa: r.irmaa  || 0,
              cur_fed:   c.fedT   || 0,
              cur_st:    c.stT    || 0,
              cur_irmaa: c.irmaa  || 0,
            };
          });

        const incChartData = opt.rows
          .filter(r => r.age >= (params.retireAge || 60) && r.age <= (params.endAge || 90))
          .filter((_, i) => i % 2 === 0 || i < 6)
          .map(r => {
            const c = cur.rows.find(cr => cr.yr === r.yr) || {};
            return {
              age: r.age,
              opt_ss:   Math.round((r.ss  || 0) * 0.85),
              opt_ab:   r.abn          || 0,
              opt_rmd:  r.rmd          || 0,
              opt_pxs:  r.pretaxSpend  || 0,
              opt_conv: r.conv         || 0,
              cur_ss:   Math.round((c.ss  || 0) * 0.85),
              cur_ab:   c.abn          || 0,
              cur_rmd:  c.rmd          || 0,
              cur_pxs:  c.pretaxSpend  || 0,
            };
          });

        const tblBox  = { flex: "0 0 250px", background: "var(--card-bg)", borderRadius: 8, border: "1px solid var(--tint-white-07)", overflow: "hidden" };
        const tblHead = { padding: "7px 10px", borderBottom: "1px solid var(--tint-white-07)", fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-secondary)", display: "flex", justifyContent: "space-between" };

        const ltRow = (color, label, optVal, curVal) => (
          <tr style={{ borderBottom: "1px solid var(--tint-white-04)" }}>
            <td style={{ padding: "5px 8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: "inline-block", flexShrink: 0 }} />
                <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{label}</span>
              </div>
            </td>
            <td style={{ padding: "5px 8px", textAlign: "right", fontSize: "var(--fs-label)", color: "var(--text-primary)", fontWeight: 400 }}>{fmtDollar(optVal)}</td>
            <td style={{ padding: "5px 8px", textAlign: "right", fontSize: "var(--fs-label)", color: "var(--text-muted)" }}>{fmtDollar(curVal)}</td>
          </tr>
        );

        return (
          <>
            <div className="chart-card">
              <div className="ct">Estimated Taxes</div>
              <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginBottom: 10 }}>
                Annual tax by type — bright bars = with conversions (OPT), muted bars = without (CUR)
              </div>
              <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                <div style={{ flex: "1 1 0", minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={taxChartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%" barGap={2}>
                      <CartesianGrid strokeDasharray="2 4" stroke="var(--row-highlight)" />
                      <XAxis dataKey="age" stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} />
                      <YAxis stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} tickFormatter={v => fmtDollar(v)} width={MONEY_AXIS_WIDTH} />
                      <Tooltip content={<TaxYearTip />} />
                      <Bar dataKey="opt_fed"   stackId="opt" fill="var(--chart-8)"                name="OPT Federal" />
                      <Bar dataKey="opt_st"    stackId="opt" fill="var(--chart-3)"                name="OPT State" />
                      <Bar dataKey="opt_irmaa" stackId="opt" fill="var(--chart-1)"                name="OPT IRMAA"  radius={[2,2,0,0]} />
                      <Bar dataKey="cur_fed"   stackId="cur" fill="var(--tint-indigo-30)"   name="CUR Federal" />
                      <Bar dataKey="cur_st"    stackId="cur" fill="rgba(251,146,60,0.3)"   name="CUR State" />
                      <Bar dataKey="cur_irmaa" stackId="cur" fill="var(--tint-red-30)"  name="CUR IRMAA"  radius={[2,2,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div style={tblBox}>
                  <div style={tblHead}>
                    <span>Lifetime</span>
                    <div style={{ display: "flex", gap: 12 }}>
                      <span style={{ color: "var(--chart-4)" }}>With Conv</span>
                      <span style={{ color: "var(--text-faint)" }}>Without</span>
                    </div>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <tbody>
                      {ltRow("var(--chart-8)", "Federal Income Tax", optFedTotal, curFedTotal)}
                      {!isNoTaxState && ltRow("var(--chart-3)", "State Income Tax", optStTotal, curStTotal)}
                      {ltRow("var(--chart-1)", "IRMAA Surcharges", opt.cIrmaa || 0, cur.cIrmaa || 0)}
                      <tr style={{ borderTop: "2px solid var(--tint-white-10)", background: "var(--card-bg)" }}>
                        <td style={{ padding: "6px 8px", fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-primary)" }}>Total</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: taxD > 0 ? "var(--accent-gold)" : "var(--positive)" }}>{fmtDollar(opt.cTax)}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--text-secondary)" }}>{fmtDollar(cur.cTax)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="chart-card">
              <div className="ct">Gross Taxable Income by Source</div>
              <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginBottom: 10 }}>
                What generates taxable income each year — bright bars = with conversions, muted = without
              </div>
              <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                <div style={{ flex: "1 1 0", minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={incChartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%" barGap={2}>
                      <CartesianGrid strokeDasharray="2 4" stroke="var(--row-highlight)" />
                      <XAxis dataKey="age" stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} />
                      <YAxis stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} tickFormatter={v => fmtDollar(v)} width={MONEY_AXIS_WIDTH} />
                      <Tooltip content={<IncYearTip />} />
                      <Bar dataKey="opt_ss"   stackId="opt" fill="var(--accent-teal)"                  name="OPT Social Sec." />
                      <Bar dataKey="opt_ab"   stackId="opt" fill="var(--accent-gold)"                  name="OPT Annuity" />
                      <Bar dataKey="opt_rmd"  stackId="opt" fill="var(--accent-purple)"                  name="OPT RMD" />
                      <Bar dataKey="opt_pxs"  stackId="opt" fill="var(--chart-2)"                  name="OPT Pretax Draw" />
                      <Bar dataKey="opt_conv" stackId="opt" fill="var(--positive)"                  name="OPT Conversion"  radius={[2,2,0,0]} />
                      <Bar dataKey="cur_ss"   stackId="cur" fill="var(--tint-sky-30)"     name="CUR Social Sec." />
                      <Bar dataKey="cur_ab"   stackId="cur" fill="rgba(251,191,36,0.3)"     name="CUR Annuity" />
                      <Bar dataKey="cur_rmd"  stackId="cur" fill="var(--tint-violet-400-30)"    name="CUR RMD" />
                      <Bar dataKey="cur_pxs"  stackId="cur" fill="rgba(96,165,250,0.3)"     name="CUR Pretax Draw" radius={[2,2,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div style={tblBox}>
                  <div style={tblHead}>
                    <span>Lifetime</span>
                    <div style={{ display: "flex", gap: 12 }}>
                      <span style={{ color: "var(--accent-teal)" }}>With Conv</span>
                      <span style={{ color: "var(--text-faint)" }}>Without</span>
                    </div>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <tbody>
                      {ltRow("var(--accent-teal)", "Social Security (85%)", optSSTotal, curSSTotal)}
                      {(optAbTotal > 0 || curAbTotal > 0) && ltRow("var(--accent-gold)", "Annuity / Benefit", optAbTotal, curAbTotal)}
                      {ltRow("var(--accent-purple)", "Required Min. Dist.", opt.cRmd || 0, cur.cRmd || 0)}
                      {(optPxsTotal > 0 || curPxsTotal > 0) && ltRow("var(--chart-2)", "Pretax Withdrawals", optPxsTotal, curPxsTotal)}
                      {(opt.cConv || 0) > 0 && ltRow("var(--positive)", "Roth Conversions", opt.cConv || 0, 0)}
                      <tr style={{ borderTop: "2px solid var(--tint-white-10)", background: "var(--card-bg)" }}>
                        <td style={{ padding: "6px 8px", fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-primary)" }}>Total Taxable Inc.</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--accent-teal)" }}>{fmtDollar(optTotInc)}</td>
                        <td style={{ padding: "6px 8px", textAlign: "right", fontSize: "var(--fs-label)", fontWeight: 700, color: "var(--text-secondary)" }}>{fmtDollar(curTotInc)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="chart-card">
              <div className="ct">Effective Tax Rate · Optimized vs Current Plan</div>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart
                  data={opt.rows.filter((_, i) => i % 2 === 0).map(r => {
                    const c = cur.rows.find(cr => cr.yr === r.yr);
                    return { age: r.age, "OPT Rate": r.effR, "CUR Rate": c ? c.effR : 0 };
                  })}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="2 4" stroke="var(--row-highlight)" />
                  <XAxis dataKey="age" stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} />
                  <YAxis stroke="var(--card-border)" tick={{ fill: "var(--text-faint)", fontSize: "var(--fs-small)" }} tickFormatter={v => (v * 100).toFixed(0) + "%"} width={36} />
                  <Tooltip content={<RateTip />} />
                  <Legend wrapperStyle={{ fontSize: "var(--fs-small)" }} formatter={(v) => <span style={{ color: "var(--text-secondary)" }}>{v}</span>} />
                  <Line type="monotone" dataKey="OPT Rate" stroke="var(--positive)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="CUR Rate" stroke="var(--chart-1)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        );
      })()}
      {view === "table" && (
        <div className="chart-card" style={{ overflowX: "auto" }}>
          <div className="ct">Year-by-Year Comparison Table</div>
          <div style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", marginBottom: 10, lineHeight: 1.5, padding: "6px 8px", background: "var(--card-bg)", borderRadius: 6, border: "1px solid var(--tint-white-06)" }}>
            <strong style={{ color: "var(--text-primary)" }}>OPT</strong> = With Roth conversion ladder &nbsp;|&nbsp; <strong style={{ color: "var(--text-primary)" }}>CUR</strong> = Without conversions &nbsp;|&nbsp; <span style={{ color: "var(--chart-1)" }}>Red numbers</span> = you're paying more tax that year by choice to pay less at {rmdAge}
          </div>
          <table className="roth-tbl">
            <thead>
              <tr>
                <th>Year</th>
                <th>Age</th>
                <th style={{ borderLeft: "2px solid var(--tint-indigo-40)", color: "#a5b4fc" }}>OPT Rate</th>
                <th style={{ color: "var(--text-secondary)" }}>CUR Rate</th>
                <th style={{ borderLeft: "2px solid rgba(255,111,122,0.4)", color: "var(--chart-1)" }}>OPT Tax</th>
                <th style={{ color: "var(--text-secondary)" }}>CUR Tax</th>
                <th style={{ borderLeft: "2px solid rgba(52,211,153,0.4)", color: "var(--positive)" }}>Opt RMD</th>
                <th style={{ color: "var(--text-secondary)" }}>Cur RMD</th>
              </tr>
            </thead>
            <tbody>
              {opt.rows
                .filter((r) => r.age >= (params.retireAge || 60) && r.age <= (params.endAge || 90))
                .filter((_, i) => i % 2 === 0 || i < 12)
                .map((r) => {
                  const c = cur.rows.find((cr) => cr.yr === r.yr);
                  return (
                    <tr key={r.yr} className={r.conv > 0 ? "gold" : ""}>
                      <td>{r.yr}</td>
                      <td style={{ color: "var(--text-secondary)" }}>{r.age}</td>
                      <td style={{ borderLeft: "2px solid var(--tint-indigo-20)", background: "var(--tint-indigo-05)" }}>{(r.effR * 100).toFixed(0)}%</td>
                      <td style={{ background: "var(--tint-indigo-05)" }}>{c ? (c.effR * 100).toFixed(0) : "0"}%</td>
                      <td style={{ color: "var(--chart-1)", borderLeft: "2px solid var(--tint-red-20)", background: "var(--tint-red-05)" }}>{fmtDollar(r.totT)}</td>
                      <td style={{ color: "var(--text-secondary)", background: "var(--tint-red-05)" }}>
                        {c ? fmtDollar(c.totT) : "$0"}
                      </td>
                      <td style={{ color: "var(--positive)", borderLeft: "2px solid rgba(52,211,153,0.2)", background: "var(--tint-green-05)" }}>
                        {r.rmd > 0 ? fmtDollar(r.rmd) : "-"}
                      </td>
                      <td style={{ color: "var(--chart-1)", background: "var(--tint-green-05)" }}>
                        {c && c.rmd > 0 ? fmtDollar(c.rmd) : "-"}
                      </td>
                    </tr>
                  );
                })}
              <tr style={{ borderTop: "2px solid var(--tint-white-15)", background: "var(--card-bg)" }}>
                <td colSpan={2} style={{ fontWeight: 700, color: "var(--text-primary)", textAlign: "left" }}>Lifetime Totals</td>
                <td colSpan={2} style={{ borderLeft: "2px solid var(--tint-indigo-20)", background: "var(--tint-indigo-05)" }} />
                <td style={{ color: "var(--chart-1)", fontWeight: 700, borderLeft: "2px solid var(--tint-red-20)", background: "var(--tint-red-05)" }}>{fmtDollar(opt.cTax)}</td>
                <td style={{ color: "var(--text-secondary)", fontWeight: 700, background: "var(--tint-red-05)" }}>{fmtDollar(cur.cTax)}</td>
                <td colSpan={2} style={{ color: cur.cTax - opt.cTax > 0 ? "var(--positive)" : "var(--chart-1)", fontWeight: 700, textAlign: "left", borderLeft: "2px solid rgba(52,211,153,0.2)", background: "var(--tint-green-05)" }}>
                  {cur.cTax - opt.cTax > 0 ? `Saves ${fmtDollar(cur.cTax - opt.cTax)}` : `Costs ${fmtDollar(opt.cTax - cur.cTax)} more`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {view === "scenarios" && (() => {
        const baseCur = cur;            //#C0517
        const baseOpt = opt;            //#C0518
        const noTaxOpt = exNoTax.opt;   //#C0519
        const userState = params.stateOfResidence || "Your State";
        const allYears = baseOpt.rows.filter(r => r.age >= (params.retireAge || 60));
        const stSave = baseCur.cTax - baseOpt.cTax;
        const ntSave = baseCur.cTax - noTaxOpt.cTax;
        return (
          <div className="chart-card" style={{ overflowX: "auto" }}>
            <div className="ct">Three scenarios compared</div>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", marginBottom: 10, lineHeight: 1.5, padding: "6px 8px", background: "var(--card-bg)", borderRadius: 6, border: "1px solid var(--tint-white-06)" }}>
              <strong style={{ color: "var(--chart-1)" }}>No Conversion</strong> = stay put, do nothing &nbsp;|&nbsp;
              <strong style={{ color: "var(--accent-teal)" }}>{userState} + Convert</strong> = stay put, execute Roth ladder &nbsp;|&nbsp;
              <strong style={{ color: "var(--positive)" }}>No-Tax State + Convert</strong> = move to a no-income-tax state, execute Roth ladder
            </div>
            <table className="roth-tbl">
              <thead>
                {/*#C0520*/}
                <tr>
                  <th rowSpan={2} style={{ verticalAlign: "bottom" }}>Year</th>
                  <th rowSpan={2} style={{ verticalAlign: "bottom" }}>Age</th>
                  <th colSpan={3} style={{ color: "var(--chart-1)", background: "var(--bg-danger)", textAlign: "center", borderBottom: "2px solid rgba(255,111,122,0.45)", borderLeft: "2px solid rgba(255,111,122,0.45)", paddingBottom: 5, fontSize: "var(--fs-small)", fontWeight: 700, letterSpacing: "0.04em" }}>
                    No Conversion
                  </th>
                  <th colSpan={3} style={{ color: "var(--accent-teal)", background: "rgba(90,209,240,0.13)", textAlign: "center", borderBottom: "2px solid var(--tint-sky-45)", borderLeft: "2px solid var(--tint-sky-45)", paddingBottom: 5, fontSize: "var(--fs-small)", fontWeight: 700, letterSpacing: "0.04em" }}>
                    {userState} + Convert
                  </th>
                  <th colSpan={3} style={{ color: "var(--positive)", background: "rgba(52,211,153,0.13)", textAlign: "center", borderBottom: "2px solid rgba(52,211,153,0.45)", borderLeft: "2px solid rgba(52,211,153,0.45)", paddingBottom: 5, fontSize: "var(--fs-small)", fontWeight: 700, letterSpacing: "0.04em" }}>
                    No-Tax State + Convert
                  </th>
                </tr>
                {/*#C0521*/}
                <tr>
                  <th style={{ color: "var(--chart-1)", background: "var(--tint-red-07)", borderLeft: "2px solid rgba(255,111,122,0.35)" }}>Roth $</th>
                  <ThInfo style={{ color: "var(--chart-1)", background: "var(--tint-red-07)", cursor: "help" }} tip={`Total income tax owed this year = federal + ${userState} state tax combined. Hover any data cell for the federal / state split.`}>Total Tax</ThInfo>
                  <th style={{ color: "var(--text-secondary)", background: "var(--tint-red-07)" }}>IRA Bal</th>
                  <th style={{ color: "var(--accent-teal)", background: "var(--tint-sky-07)", borderLeft: "2px solid rgba(90,209,240,0.35)" }}>Roth $</th>
                  <ThInfo style={{ color: "var(--accent-teal)", background: "var(--tint-sky-07)", cursor: "help" }} tip={`Total income tax owed this year = federal + ${userState} state tax combined. Hover any data cell for the federal / state split.`}>Total Tax</ThInfo>
                  <th style={{ color: "var(--text-secondary)", background: "var(--tint-sky-07)" }}>IRA Bal</th>
                  <th style={{ color: "var(--positive)", background: "var(--tint-green-07)", borderLeft: "2px solid rgba(52,211,153,0.35)" }}>Roth $</th>
                  <ThInfo style={{ color: "var(--positive)", background: "var(--tint-green-07)", cursor: "help" }} tip={"Federal income tax only — no state income tax applies in this scenario (no-tax state). Hover any data cell to confirm the $0 state split."}>Total Tax</ThInfo>
                  <th style={{ color: "var(--text-secondary)", background: "var(--tint-green-07)" }}>IRA Bal</th>
                </tr>
              </thead>
              <tbody>
                {allYears.map(r => {
                  const nc = baseCur.rows.find(x => x.yr === r.yr) || {};
                  const bo = baseOpt.rows.find(x => x.yr === r.yr) || {};
                  const nt = noTaxOpt.rows.find(x => x.yr === r.yr) || {};
                  const hasConv = bo.conv > 0 || nt.conv > 0;
                  return (
                    <tr key={r.yr} style={{ background: hasConv ? "var(--tint-teal-600-06)" : undefined }}>
                      <td>{r.yr}</td>
                      <td style={{ color: "var(--text-secondary)" }}>{r.age}</td>
                      {/*#C0522*/}
                      <td style={{ color: "var(--chart-1)", background: "var(--tint-red-07)", borderLeft: "2px solid var(--tint-red-25)" }}>{nc.conv > 0 ? fmtDollar(nc.conv) : "—"}</td>
                      <td style={{ color: "var(--chart-1)", background: "var(--tint-red-07)", cursor: "help" }} title={`Fed: ${fmtDollar(nc.fedT || 0)} | State: ${fmtDollar(nc.stT || 0)}`}>{fmtDollar(nc.totT || 0)}</td>
                      <td style={{ color: "var(--text-secondary)", background: "var(--tint-red-07)" }}>{fmtDollar(nc.pT || 0)}</td>
                      {/*#C0523*/}
                      <td style={{ color: "var(--accent-teal)", fontWeight: bo.conv > 0 ? 600 : 400, background: "var(--tint-sky-07)", borderLeft: "2px solid var(--tint-sky-25)" }}>{bo.conv > 0 ? fmtDollar(bo.conv) : "—"}</td>
                      <td style={{ color: "var(--accent-teal)", background: "var(--tint-sky-07)", cursor: "help" }} title={`Fed: ${fmtDollar(bo.fedT || 0)} | State: ${fmtDollar(bo.stT || 0)}`}>{fmtDollar(bo.totT || 0)}</td>
                      <td style={{ color: "var(--text-secondary)", background: "var(--tint-sky-07)" }}>{fmtDollar(bo.pT || 0)}</td>
                      {/*#C0524*/}
                      <td style={{ color: "var(--positive)", fontWeight: nt.conv > 0 ? 600 : 400, background: "var(--tint-green-07)", borderLeft: "2px solid rgba(52,211,153,0.25)" }}>{nt.conv > 0 ? fmtDollar(nt.conv) : "—"}</td>
                      <td style={{ color: "var(--positive)", background: "var(--tint-green-07)", cursor: "help" }} title={`Fed: ${fmtDollar(nt.fedT || 0)} | State: $0 (no-tax state)`}>{fmtDollar(nt.totT || 0)}</td>
                      <td style={{ color: "var(--text-secondary)", background: "var(--tint-green-07)" }}>{fmtDollar(nt.pT || 0)}</td>
                    </tr>
                  );
                })}
                <tr style={{ borderTop: "2px solid var(--tint-white-15)", background: "var(--row-highlight)", fontWeight: 700 }}>
                  <td colSpan={2} style={{ color: "var(--text-primary)" }}>Lifetime Totals</td>
                  <td style={{ color: "var(--chart-1)", background: "var(--tint-red-07)", borderLeft: "2px solid var(--tint-red-25)" }}>—</td>
                  <td style={{ color: "var(--chart-1)", background: "var(--tint-red-07)" }}>{fmtDollar(baseCur.cTax)}</td>
                  <td style={{ color: "var(--text-secondary)", background: "var(--tint-red-07)" }}>{fmtDollar(baseCur.rows[baseCur.rows.length-1]?.pT || 0)}</td>
                  <td style={{ color: "var(--accent-teal)", background: "var(--tint-sky-07)", borderLeft: "2px solid var(--tint-sky-25)" }}>{fmtDollar(baseOpt.cConv)}</td>
                  <td style={{ color: stSave > 0 ? "var(--positive)" : "var(--chart-1)", background: "var(--tint-sky-07)" }}>{fmtDollar(baseOpt.cTax)} {stSave > 0 ? `(saves ${fmtDollar(stSave)})` : `(costs ${fmtDollar(-stSave)} more)`}</td>
                  <td style={{ color: "var(--text-secondary)", background: "var(--tint-sky-07)" }}>{fmtDollar(baseOpt.rows[baseOpt.rows.length-1]?.pT || 0)}</td>
                  <td style={{ color: "var(--positive)", background: "var(--tint-green-07)", borderLeft: "2px solid rgba(52,211,153,0.25)" }}>{fmtDollar(noTaxOpt.cConv)}</td>
                  <td style={{ color: ntSave > 0 ? "var(--positive)" : "var(--chart-1)", background: "var(--tint-green-07)" }}>{fmtDollar(noTaxOpt.cTax)} {ntSave > 0 ? `(saves ${fmtDollar(ntSave)})` : `(costs ${fmtDollar(-ntSave)} more)`}</td>
                  <td style={{ color: "var(--text-secondary)", background: "var(--tint-green-07)" }}>{fmtDollar(noTaxOpt.rows[noTaxOpt.rows.length-1]?.pT || 0)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })()}
      <div
        style={{
          fontSize: "var(--fs-small)",
          color: "var(--text-faint)",
          fontStyle: "italic",
          textAlign: "center",
        }}
      >
        This analysis is for planning purposes only. Consult a tax professional
        before executing Roth conversions. Progressive fed brackets (IRS Rev.
        Proc. 2025-32) · NJ graduated rates · Joint &amp; Last Survivor RMD table ·
        7% growth assumption · Conversion tax default funded from your taxable /
        HSA / cash bucket (Vanguard BETR best practice — lowest effective rate).
        Override in Assumptions → Roth Conversion Strategy.
      </div>
    </div>
  );
}
