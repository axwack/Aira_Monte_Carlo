import React, { useState } from "react";
import { InfoModal } from "../InfoModal";
import { hasIncome } from "./collegeAid.js";
import { money, NumIn, minFor } from "./collegeFields.jsx";

/** The income boxes for one year, each with where to find it on the tax return. */
const MAIN = [
  ["wages", "Wages", "Form 1040, line 1z"],
  ["other", "Other Income", "Interest, dividends, rent, K-1 and anything else in AGI. A loss is negative."],
  ["gains", "Capital Gains", "Form 1040, line 7a"],
];
const EXTRA = [
  ["selfEmp", "Self-Employment", "Schedule 1, line 3. A loss is negative."],
  ["ss", "Social Security", "Total benefits, Form 1040, line 6a"],
  ["adjust", "SAI Adjustments", "Add tax-exempt interest, IRA deductions and untaxed pensions. Subtract education credits, taxable grants and work-study."],
  ["fedTax", "Fed Tax Paid", "Form 1040, line 24, conversion included. Leave 0 to use AiRA's estimate."],
];

const small = { fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.45 };
const heading = { fontSize: "var(--fs-body)", fontWeight: 700, color: "var(--text-primary)", margin: "0 0 8px" };

const Line = ({ label, value, total, note }) => (
  <div style={{ padding: "5px 0", ...(total && { borderTop: "1px solid var(--card-border)", fontWeight: 700, color: "var(--text-primary)" }) }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, lineHeight: 1.4 }}>
      <span>{label}</span><span style={{ fontFamily: "var(--font-mono)", whiteSpace: "nowrap" }}>{value}</span>
    </div>
    {note && <div style={{ ...small, fontWeight: 400 }}>{note}</div>}
  </div>
);

function Fields({ year, inc, setInc }) {
  // Open when a rarely used box holds a value, so nothing counts unseen. Decided once: clearing a box must not hide it.
  const [more, setMore] = useState(() => EXTRA.some(([k]) => inc[k]));
  return (
    <>
      {(more ? [...MAIN, ...EXTRA] : MAIN).map(([k, label, hint]) => (
        <div key={k} style={{ marginBottom: 10 }}>
          <label style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 12, alignItems: "center", color: "var(--text-primary)" }}>
            {label}
            <NumIn label={`${k} ${year}`} value={inc[k] || 0} min={minFor(k)} onChange={(v) => setInc(year, k, v)} />
          </label>
          <div style={small}>{hint}</div>
        </div>
      ))}
      {!more && <button type="button" className="sb-edit" onClick={() => setMore(true)}>Show More Income Fields</button>}
    </>
  );
}

/** How one tax year's income becomes the SAI, and what the conversion cost. All figures come from the row; none are worked out here. */
export default function CollegeYearDetails({ row: r, inc, source, typed, benefits, past, laterPct, setInc, onReset, prevYear, nextYear, onYear, onClose }) {
  const p = r.byStudent[0].steps.parent;
  const aidYears = [...new Set(r.students.map((s) => s.aidYear))].join(" and ");
  return (
    <InfoModal title={`${r.taxYear} Income, Used For ${aidYears} Aid`} maxWidth={860} bodyMaxHeight="calc(100vh - 250px)" closeLabel="Done" open onClose={onClose}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, minHeight: 20 }}>
        <span>{prevYear && <button type="button" className="sb-edit" onClick={() => onYear(prevYear)}>Previous Year ({prevYear})</button>}</span>
        <span>{nextYear && <button type="button" className="sb-edit" onClick={() => onYear(nextYear)}>Next Year ({nextYear})</button>}</span>
      </div>
      <div aria-live="polite" style={{ marginBottom: 18, color: "var(--text-primary)", lineHeight: 1.5 }}>
        {r.byStudent.map((b, i) => (
          <div key={b.name + i} style={{ fontSize: "var(--fs-h2)", fontWeight: 700 }}>
            {b.name}&apos;s SAI is {money(b.sai1)}.{r.conv > 0 && b.sai0 !== b.sai1 && <> Without the conversion it would be {money(b.sai0)}.</>}
          </div>
        ))}
        {!hasIncome(inc) && !r.conv && <div>No income is entered for {r.taxYear}, so this assumes $0.</div>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 32 }}>
        <section>
          <h3 style={heading}>Your Numbers</h3>
          <div style={{ ...small, marginBottom: 10 }}>
            Income from: {source || "None"}.{" "}
            {typed && <button type="button" className="sb-edit" aria-label={`Reset ${r.taxYear} income`} onClick={onReset}>Reset</button>}
          </div>
          <Fields key={r.taxYear} year={r.taxYear} inc={inc} setInc={setInc} />
          <div style={{ ...small, marginTop: 10 }}>Line numbers are from the 2025 tax forms. Change the Roth conversion in the table.</div>
        </section>
        <section>
          <h3 style={heading}>How We Got There</h3>
          <Line label="Adjusted Gross Income (AGI)" value={money(r.agi)} note={r.conv > 0 ? `Includes the ${money(r.conv)} Roth conversion` : null} />
          {Boolean(inc.adjust) && <Line label="SAI Adjustments" value={money(inc.adjust)} />}
          <Line label="Federal Tax" value={money(-p.fedTaxPaid)} note={inc.fedTax > 0 ? null : "AiRA's estimate"} />
          <Line label="Payroll Tax Allowance" value={money(-p.payroll)} />
          <Line label="Living Allowance For Your Family Size" value={money(-p.ipa)} />
          <Line label="Work Expense Allowance" value={money(-p.eea)} />
          <Line total label="Income FAFSA Counts" value={money(p.pai)} />
          <Line label="From Savings And Business" value={money(p.pca)}
            note={r.assetsExempt ? (benefits ? "Skipped because of the federal benefit you ticked" : "Skipped: income under $60,000 with a simple return") : "12% of what FAFSA counts"} />
          <Line label="Parents' Share" value={money(p.contribution)} note="From the FAFSA rate table, 22% to 47%" />
          {r.byStudent.map((b, i) => {
            const own = b.steps.own.fromIncome + b.steps.own.fromAssets;
            return (
              <React.Fragment key={b.name + i}>
                {own > 0 && <Line label={`${b.name}'s Own Income And Savings`} value={money(own)} />}
                <Line total label={`${b.name}'s SAI`} value={money(b.sai1)}
                  note={b.steps.capped ? "Income is low enough for the maximum Pell Grant, so the SAI can't be above $0" : b.steps.floored ? "The lowest an SAI can go" : null} />
              </React.Fragment>
            );
          })}
          <h3 style={{ ...heading, marginTop: 22 }}>What The Conversion Costs</h3>
          {r.conv > 0 ? (
            <>
              <Line label="Tax On The Conversion" value={money(r.convTax)} note="AiRA's estimate" />
              <Line label="Aid Lost" value={money(r.aidLost)} note="If the school meets full need" />
              <Line total label="Cost Per Dollar Converted" value={`${Math.round((r.cost / r.conv) * 100)}¢`} />
            </>
          ) : <div>No Roth conversion is entered for {r.taxYear}.</div>}
          {r.byStudent.map((b, i) => (
            <Line key={b.name + i} label={`${b.name}'s Pell Grant`} value={r.conv > 0 && b.pell0 !== b.pell1 ? `${b.pell0} → ${b.pell1}` : b.pell1} />
          ))}
          <div style={{ ...small, marginTop: 6 }}>
            {past ? `${r.taxYear} has ended, so there is nothing left to convert.`
              : r.best?.conv > 0 ? `Suggested conversion: ${money(r.best.conv)}. It saves about ${money(r.best.saving)} against converting later at ${laterPct}%.`
              : r.best ? `Suggested conversion: $0. Each dollar would cost more now than ${laterPct}% later.`
              : "Add income to see a suggested conversion."}
          </div>
        </section>
      </div>
    </InfoModal>
  );
}
