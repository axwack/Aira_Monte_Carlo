import React, { useState } from "react";
import { collegeAidRows, fafsaIncomeYears } from "./collegeAid";
import HelpPage from "../HelpPage";
import { ABOUT_FEATURES } from "../about";

/**
 * College tab: which tax years count for FAFSA, and what a Roth conversion in
 * each of them costs in tax plus need-based aid. `taxFor(year, income, conv)`
 * is the plan's own tax function (calcYearTax), passed in from RothLadder.
 */
const money = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;
const num = { fontFamily: "'JetBrains Mono',monospace", textAlign: "right" };
const inputStyle = {
  width: "100%", background: "#0d1b2a", border: "1px solid #1e3a5f", color: "var(--text-primary)",
  borderRadius: 6, padding: "4px 6px", fontSize: "var(--fs-label)", ...num,
};
const NumIn = ({ value, onChange, step = 1000, label }) => (
  <input type="number" aria-label={label} value={value} min={0} step={step} style={inputStyle}
    onFocus={(e) => e.target.select()} onChange={(e) => onChange(Number(e.target.value) || 0)} />
);
const EMPTY = { wages: 0, other: 0, gains: 0, conversion: 0 };

// The College Pass is a paid one-year pass. There is no purchase flow yet, so
// everyone sees the label; the panel itself still works.
export const COLLEGE_PAID = false;

export default function CollegeAidPanel({ taxFor, mfj, firstYear, profileAssets = 0 }) {
  const [assetsOverride, setAssetsOverride] = useState(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [children, setChildren] = useState([{ name: "Child 1", start: firstYear + 1, years: 4, coa: 40_000 }]);
  const [hh, setHousehold] = useState({ familySize: 4, businessNetWorth: 0 });
  const household = { ...hh, assets: assetsOverride ?? profileAssets };
  const [income, setIncome] = useState({});
  const incomeFor = (y) => income[y] || EMPTY;
  const setInc = (y, k, v) => setIncome((m) => ({ ...m, [y]: { ...incomeFor(y), [k]: v } }));
  const setChild = (i, k, v) => setChildren((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const years = [...fafsaIncomeYears(children).keys()];
  const rows = collegeAidRows({ children, incomeFor, taxFor, household: { ...household, mfj } });
  const lastYear = years[years.length - 1];
  const tot = rows.reduce((t, r) => ({ conv: t.conv + r.conv, tax: t.tax + r.convTax, aid: t.aid + r.aidLost }), { conv: 0, tax: 0, aid: 0 });
  const copyDown = () => setIncome((m) => Object.fromEntries(years.map((y) => [y, { ...incomeFor(years[0]), conversion: (m[y] || EMPTY).conversion }])));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {pricingOpen && (
        <HelpPage entries={ABOUT_FEATURES.filter((e) => e.id === "pricing")} initialId="pricing" onClose={() => setPricingOpen(false)} />
      )}
      {!COLLEGE_PAID && (
        <div style={{ fontSize: "var(--fs-small)", color: "var(--accent-gold)" }}>
          <strong>Paid Only*</strong> College Planner is part of the College Pass, a one-year pass.{" "}
          <button type="button" className="sb-edit" onClick={() => setPricingOpen(true)}>See Pricing</button>
        </div>
      )}
      <div className="chart-card">
        <div className="ct">Children In College</div>
        <table className="roth-tbl">
          <thead><tr><th>Name</th><th>First Fall</th><th>Years</th><th>Cost Of Attendance / Year</th><th /></tr></thead>
          <tbody>
            {children.map((c, i) => (
              <tr key={i}>
                <td><input aria-label="Child name" value={c.name} onChange={(e) => setChild(i, "name", e.target.value)} style={{ ...inputStyle, textAlign: "left" }} /></td>
                <td><NumIn label="First fall" value={c.start} step={1} onChange={(v) => setChild(i, "start", v)} /></td>
                <td><NumIn label="Years" value={c.years} step={1} onChange={(v) => setChild(i, "years", v)} /></td>
                <td><NumIn label="Cost of attendance" value={c.coa} onChange={(v) => setChild(i, "coa", v)} /></td>
                <td>{children.length > 1 && (
                  <button type="button" className="sb-edit" onClick={() => setChildren((cs) => cs.filter((_, j) => j !== i))}>Remove</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="sb-edit" style={{ marginTop: 6 }}
          onClick={() => setChildren((cs) => [...cs, { name: `Child ${cs.length + 1}`, start: firstYear + 3, years: 4, coa: 40_000 }])}>
          Add Child
        </button>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 10 }}>
          {[["Family Size (Incl. Students)", "familySize", 1], ["Parents' Cash + Investments", "assets", 1000], ["Business Net Worth", "businessNetWorth", 1000]].map(([lbl, k, step]) => (
            <label key={k} style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
              {lbl}
              <NumIn label={lbl} value={household[k]} step={step}
                onChange={(v) => (k === "assets" ? setAssetsOverride(v) : setHousehold((h) => ({ ...h, [k]: v })))} />
            </label>
          ))}
        </div>
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
          {assetsOverride == null
            ? <>Cash + investments from your profile&apos;s cash and taxable accounts ({money(profileAssets)}). Edit to override. </>
            : <>Overridden; your profile&apos;s cash and taxable accounts total {money(profileAssets)}.{" "}
                <button type="button" className="sb-edit" onClick={() => setAssetsOverride(null)}>Reset To Profile</button>{" "}</>}
          FAFSA does not count retirement accounts or your home.
        </div>
      </div>

      <div className="chart-card" style={{ overflowX: "auto" }}>
        <div className="ct">Tax Years FAFSA Counts</div>
        {lastYear != null && (
          <div style={{ fontSize: "var(--fs-small)", color: "var(--accent-teal)", marginBottom: 6 }}>
            Income from {lastYear + 1} on no longer counts for FAFSA.
          </div>
        )}
        <table className="roth-tbl">
          <thead>
            <tr>
              <th>Tax Year</th><th>Counts For</th><th>Wages</th><th>Other Income</th><th>Capital Gains</th><th>Roth Conversion</th>
              <th>AGI</th><th>SAI</th><th>Aid Lost</th><th>Tax On Conversion</th><th>Cost Per $1</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const inc = incomeFor(r.taxYear);
              return (
                <tr key={r.taxYear}>
                  <td>{r.taxYear}</td>
                  <td style={{ fontSize: "var(--fs-small)" }}>{r.students.map((s) => `${s.name} ${s.aidYear}`).join(", ")}</td>
                  {["wages", "other", "gains", "conversion"].map((k) => (
                    <td key={k} style={{ minWidth: 90 }}><NumIn label={`${k} ${r.taxYear}`} value={inc[k]} onChange={(v) => setInc(r.taxYear, k, v)} /></td>
                  ))}
                  <td style={num}>{money(r.agi)}</td>
                  <td style={num}>{r.conv > 0 ? `${money(r.sai0)} → ${money(r.sai1)}` : money(r.sai0)}</td>
                  <td style={{ ...num, color: r.aidLost > 0 ? "var(--accent-red, #ef4444)" : undefined }}>{money(r.aidLost)}</td>
                  <td style={num}>{money(r.convTax)}</td>
                  <td style={num}>{r.conv > 0 ? `${Math.round((r.cost / r.conv) * 100)}¢` : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button type="button" className="sb-edit" style={{ marginTop: 6 }} onClick={copyDown}>
          Copy {years[0]} Income To Every Year
        </button>
        {tot.conv > 0 && (
          <div style={{ marginTop: 8, color: "var(--text-secondary)" }}>
            Converting {money(tot.conv)} in these years costs {money(tot.tax)} in tax and {money(tot.aid)} in aid:{" "}
            <strong>{Math.round(((tot.tax + tot.aid) / tot.conv) * 100)}¢ per dollar</strong>.
          </div>
        )}
      </div>

      <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.5 }}>
        Federal SAI, 2027-28 formula, parents' side. Aid lost assumes the school meets full need: it is the drop in
        cost of attendance minus SAI, so a family whose SAI is already above the cost loses nothing. The student's own
        income and assets are not included. CSS Profile schools use their own formula. Tax uses your filing status
        and state from Plan inputs; capital gains are taxed at long-term rates, on top of other income.
      </div>
    </div>
  );
}
