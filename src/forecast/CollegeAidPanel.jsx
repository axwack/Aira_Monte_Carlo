import React, { useEffect, useRef, useState } from "react";
import { buildCollegeAnalysis, fafsaIncomeYears, hasIncome, nextChildName } from "./collegeAid.js";
import HelpPage from "../HelpPage";
import { ABOUT_FEATURES } from "../about";
import CollegeReport from "./CollegeReport";
import CollegeYearDetails from "./CollegeYearDetails";
import { money, num, inputStyle, NumIn } from "./collegeFields.jsx";

/**
 * College tab: which tax years count for FAFSA, and what a Roth conversion in
 * each of them costs in tax plus need-based aid. `taxFor(year, income, conv)`
 * is the plan's own tax function (calcYearTax), passed in from RothLadder.
 */
/** Small "Paid" pill for paid features: a label, not a lock. */
export function PaidBadge({ onClick, title = "Part of the College Pass" }) {
  const style = {
    display: "inline-block", marginLeft: 6, padding: "1px 7px", borderRadius: 999,
    border: "1px solid var(--accent-gold)", color: "var(--accent-gold)", background: "transparent",
    fontSize: "var(--fs-small)", fontWeight: 700, letterSpacing: "0.02em", lineHeight: "16px", verticalAlign: "middle",
    fontFamily: "var(--font-sans)", cursor: onClick ? "pointer" : "inherit",
  };
  return onClick
    ? <button type="button" style={style} onClick={onClick} title={`${title}. See pricing.`}>Paid</button>
    : <span style={style} title={title}>Paid</span>;
}

export default function CollegeAidPanel({ taxFor, mfj, firstYear, profileAssets = 0, saved, onSave, pinIncome = () => null, bracketTopFor, currentAge, passUntil = null, lifetimeStart = null }) {
  const [assetsOverride, setAssetsOverride] = useState(saved?.assetsOverride ?? null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [aidHelpOpen, setAidHelpOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [children, setChildren] = useState(saved?.children || []);
  // The first child starts next fall; later ones default three years after this year.
  const addChild = () => setChildren((cs) => [...cs, { name: nextChildName(cs), start: firstYear + (cs.length ? 3 : 1), years: 4, coa: 40_000 }]);
  const [hh, setHousehold] = useState(saved?.household || { familySize: 4, businessNetWorth: 0 });
  const [income, setIncome] = useState(saved?.income || {});
  // Suggestion settings: the rate you expect to pay if you convert after the FAFSA years,
  // and the bracket the suggestion may fill up to.
  const [openYear, setOpenYear] = useState(null);
  const [laterPct, setLaterPct] = useState(saved?.laterPct ?? 22);
  const [bracket, setBracket] = useState(saved?.bracket ?? 0.22);
  // Save to the profile on every edit (the app autosaves the profile), not on first render.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    onSave?.({ children, household: hh, assetsOverride, income, laterPct, bracket });
  }, [children, hh, assetsOverride, income, laterPct, bracket]);
  const { rows, household, incomeFor, incomeSource } = buildCollegeAnalysis({
    saved: { children, household: hh, assetsOverride, income, laterPct, bracket },
    firstYear, profileAssets, pinIncome, taxFor, bracketTopFor, mfj,
  });
  // Editing income takes the year over from Tax Room or plan wages; a conversion or tax figure does not.
  const setInc = (y, k, v) => setIncome((m) => ({ ...m, [y]: ["conversion", "adjust", "fedTax"].includes(k)
    ? { ...m[y], [k]: v } : { ...incomeFor(y), [k]: v, typed: true } }));
  const setChild = (i, k, v) => setChildren((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const setStudent = (i, k, v) => setChild(i, "student", { ...(children[i].student || {}), [k]: v });
  const years = [...fafsaIncomeYears(children).keys()];
  // A tax year that has ended can't take a conversion any more: no suggestion for it.
  const past = (r) => r.taxYear < firstYear;
  const useSuggestions = () => setIncome((m) => ({
    ...m,
    ...Object.fromEntries(rows.filter((r) => !past(r) && !r.noIncome).map((r) => [r.taxYear, { ...income[r.taxYear], conversion: r.best?.conv || 0 }])),
  }));
  const thisYear = rows.find((r) => r.taxYear === firstYear);
  const totBest = rows.filter((r) => !past(r)).reduce((t, r) => ({ conv: t.conv + (r.best?.conv || 0), saving: t.saving + (r.best?.saving || 0) }), { conv: 0, saving: 0 });
  const lastYear = years[years.length - 1];
  const tot = rows.reduce((t, r) => ({ conv: t.conv + r.conv, tax: t.tax + r.convTax, aid: t.aid + r.aidLost }), { conv: 0, tax: 0, aid: 0 });
  const copyDown = () => setIncome((m) => Object.fromEntries(years.map((y) => [y, { ...incomeFor(years[0]), conversion: m[y]?.conversion || 0, typed: true }])));
  const noIncomeYears = rows.filter((r) => r.noIncome).map((r) => r.taxYear);
  const zeroYears = rows.filter((r) => !r.noIncome && !hasIncome(incomeFor(r.taxYear))).map((r) => r.taxYear);

  const shown = rows.findIndex((r) => r.taxYear === openYear);
  const closeYear = () => { setOpenYear(null); document.getElementById(`college-year-${openYear}`)?.focus(); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {shown >= 0 && (
        <CollegeYearDetails row={rows[shown]} inc={incomeFor(openYear)} source={incomeSource(openYear)} typed={Boolean(income[openYear]?.typed)}
          benefits={Boolean(household.benefits)} past={past(rows[shown])} laterPct={laterPct} setInc={setInc}
          onReset={() => setIncome((m) => ({ ...m, [openYear]: { conversion: m[openYear]?.conversion || 0 } }))}
          prevYear={rows[shown - 1]?.taxYear} nextYear={rows[shown + 1]?.taxYear} onYear={setOpenYear} onClose={closeYear} />
      )}
      {reportOpen && (
        <CollegeReport rows={rows} children={children} household={household} laterPct={laterPct} bracket={bracket}
          firstYear={firstYear} currentAge={currentAge} onClose={() => setReportOpen(false)} />
      )}
      {aidHelpOpen && <HelpPage entries={ABOUT_FEATURES} initialId="student-aid-index" onClose={() => setAidHelpOpen(false)} />}
      {howOpen && <HelpPage entries={ABOUT_FEATURES} initialId="college-how-it-works" onClose={() => setHowOpen(false)} />}
      {pricingOpen && (
        <HelpPage entries={ABOUT_FEATURES} initialId="pricing" onClose={() => setPricingOpen(false)} />
      )}
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>College Planner</span>
        <PaidBadge onClick={() => setPricingOpen(true)} />
        <button type="button" className="sb-edit" onClick={() => setHowOpen(true)}>How This Works</button>
        {passUntil && (
          <span style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>
            College Pass active until {new Date(passUntil).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}.
          </span>
        )}
      </div>
      {bracketTopFor && (
        <div className="chart-card" style={{ borderColor: "var(--accent-teal)" }}>
          <div className="ct">Your {firstYear} Roth Conversion</div>
          {thisYear?.noIncome ? (
            <div role="alert" style={{ color: "var(--text-primary)", lineHeight: 1.55 }}>
              <strong>Add your {firstYear} income to see a suggestion.</strong> Choose Add Income in the table below, enter it in Tax Room,
              or set Current Wages in Plan inputs. With $0 income the suggested conversion would be too high.
            </div>
          ) : thisYear ? (() => {
            const b = thisYear.best || { conv: 0, saving: 0 };
            const o = thisYear;
            return (
              <>
                <div style={{ fontSize: "var(--fs-display)", fontWeight: 800, color: "var(--accent-teal)", fontFamily: "var(--font-mono)" }}>{money(b.conv)}</div>
                <div style={{ color: "var(--text-secondary)", lineHeight: 1.55, marginTop: 4 }}>
                  {b.conv > 0
                    ? <>Converting {money(b.conv)} in {firstYear} saves about {money(b.saving)} against converting it later at {laterPct}%, after the tax and any aid it costs.</>
                    : <>At a {laterPct}% tax rate later, converting in {firstYear} gains nothing: each dollar costs at least that much now in tax and lost aid. A higher rate later changes the answer.</>}
                  {" "}Your {firstYear} income sets the SAI for {thisYear.students.map((s) => `${s.name} ${s.aidYear}`).join(" and ")}: {money(o.sai0)} with no conversion,
                  against a cost of attendance of {money(Math.max(...thisYear.students.map((s) => s.coa)))}.
                  {o.sai0 >= Math.max(...thisYear.students.map((s) => s.coa)) && " Your SAI is already above the cost, so there is no need-based aid to lose and only tax counts."}
                </div>
                {b.conv > 0 && (
                  <div style={{ marginTop: 6, fontWeight: 700, color: "var(--text-primary)" }}>
                    Worth converting if your tax rate later is above {((laterPct / 100 - b.saving / b.conv) * 100).toFixed(1)}%.
                  </div>
                )}
                {b.conv > 0 && (
                  <div style={{ marginTop: 4, color: "var(--text-secondary)" }}>
                    The cost of converting now: {money(b.convTax)} in tax plus {money(b.aidLost)} in lost aid. SAI goes from {money(o.sai0)} to {money(b.sai1)}.
                  </div>
                )}
                {lifetimeStart?.amount > 0 && (
                  <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
                    Your lifetime plan on the Conversion Plan tab starts in {lifetimeStart.year} at {money(lifetimeStart.amount)}. That plan fills a tax bracket and does not count college aid, so it answers a different question than this one.
                  </div>
                )}
                <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 6 }}>
                  Uses the {firstYear} income in the table below. Change the later tax rate or the bracket to see how the number moves.{" "}
                  <button type="button" className="sb-edit" onClick={() => setReportOpen(true)}>Print The Full Analysis</button>
                </div>
              </>
            );
          })() : (
            <div style={{ color: "var(--text-secondary)" }}>
              {firstYear} income does not count for any FAFSA year you entered, so college aid does not limit this year&apos;s conversion. Use Tax Room to size it.
            </div>
          )}
        </div>
      )}
      <div className="chart-card">
        <div className="ct">Children In College</div>
        {children.length === 0 ? (
          <div style={{ color: "var(--text-secondary)" }}>
            No children entered yet.{" "}
            <button type="button" className="sb-edit" onClick={addChild}>Add a child</button>
          </div>
        ) : (<>
        <table className="roth-tbl">
          <thead><tr><th>Name</th><th>First Fall</th><th>Years</th><th>Cost Of Attendance / Year</th><th>Student AGI</th><th>Student Wages</th><th>Student Tax Paid</th><th>Student Savings</th><th /></tr></thead>
          <tbody>
            {children.map((c, i) => (
              <tr key={i}>
                <td><input aria-label="Child name" value={c.name} onChange={(e) => setChild(i, "name", e.target.value)} style={{ ...inputStyle, textAlign: "left" }} /></td>
                <td><NumIn label="First fall" value={c.start} step={1} onChange={(v) => setChild(i, "start", v)} /></td>
                <td><NumIn label="Years" value={c.years} step={1} onChange={(v) => setChild(i, "years", v)} /></td>
                <td><NumIn label="Cost of attendance" value={c.coa} onChange={(v) => setChild(i, "coa", v)} /></td>
                {[["income", "Student AGI"], ["wages", "Student wages"], ["taxPaid", "Student tax paid"], ["assets", "Student savings"]].map(([k, lbl]) => (
                  <td key={k}><NumIn label={lbl} value={c.student?.[k] || 0} onChange={(v) => setStudent(i, k, v)} /></td>
                ))}
                <td>
                  <button type="button" className="sb-edit" aria-label={`Delete ${c.name || "child"}`}
                    onClick={() => setChildren((cs) => cs.filter((_, j) => j !== i))}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="sb-edit" style={{ marginTop: 6 }} onClick={addChild}>
          Add Child
        </button>
        </>)}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 10 }}>
          {[["Family Size (Incl. Students)", "familySize", 1], ["Parents' Cash + Investments", "assets", 1000], ["Business Net Worth (Not Excluded)", "businessNetWorth", 1000]].map(([lbl, k, step]) => (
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
          FAFSA does not count retirement accounts or your home. Leave out a family business with 100 or fewer
          full-time employees and a family farm you live on.
        </div>
        {[["benefits", "Someone In The Family Received A Listed Federal Benefit (Medicaid, SNAP, Free Or Reduced Lunch, EITC, Marketplace Credit, WIC, SSI, Housing, TANF)"],
          ["simpleReturn", "Simple Return: No Schedule A, B, D, E, F Or H, And Schedule C Within $10,000"]].map(([k, lbl]) => (
          <label key={k} style={{ display: "flex", gap: 6, marginTop: 6, fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            <input type="checkbox" aria-label={k} checked={Boolean(household[k])} onChange={(e) => setHousehold((h) => ({ ...h, [k]: e.target.checked }))} />
            {lbl}
          </label>
        ))}
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", marginTop: 4 }}>
          A benefit, or income under $60,000 with a simple return, means FAFSA skips parent and student assets. The boxes apply to every year shown.
        </div>
      </div>

      <div className="chart-card" style={{ overflowX: "auto" }}>
        <div className="ct">Tax Years FAFSA Counts</div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "end", marginBottom: 8 }}>
          <label style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", width: 210 }}>
            Tax Rate If You Convert Later (%)
            <NumIn label="Tax rate if you convert later" value={laterPct} step={1} onChange={setLaterPct} />
          </label>
          <label style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            Suggest Up To The Top Of
            <select aria-label="Bracket" value={bracket} onChange={(e) => setBracket(Number(e.target.value))}
              style={{ ...inputStyle, textAlign: "left", display: "block" }}>
              {[0.12, 0.22, 0.24].map((r) => <option key={r} value={r}>{Math.round(r * 100)}% Bracket</option>)}
            </select>
          </label>
          <button type="button" className="sb-edit" onClick={useSuggestions}>Use Suggested Conversions</button>
        </div>
        {lastYear != null && (
          <div style={{ fontSize: "var(--fs-small)", color: "var(--accent-teal)", marginBottom: 6 }}>
            Income from {lastYear + 1} on no longer counts for FAFSA.
          </div>
        )}
        {(noIncomeYears.length > 0 || zeroYears.length > 0) && (
          <div role="alert" style={{ background: "var(--bg-warning)", border: "1px solid rgba(244,211,94,0.25)", borderRadius: 8, padding: "8px 12px", marginBottom: 8, color: "var(--text-primary)" }}>
            {noIncomeYears.length > 0 && <div>No income found for {noIncomeYears.join(", ")}, so there is no suggestion and the SAI shown assumes $0.</div>}
            {zeroYears.length > 0 && <div>Income is set to $0 for {zeroYears.join(", ")}. If that is wrong, the suggested conversion is too high.</div>}
          </div>
        )}
        <table className="roth-tbl">
          <thead>
            <tr>
              <th>Tax Year</th><th style={{ textAlign: "left" }}>Counts For</th><th>AGI</th><th>Roth Conversion</th><th>SAI</th><th>Aid Lost</th><th aria-label="Details" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const inc = incomeFor(r.taxYear);
              return (
                <tr key={r.taxYear}>
                  <td>{r.taxYear}</td>
                  <td style={{ fontSize: "var(--fs-small)", minWidth: 120, textAlign: "left" }}>
                    {r.students.map((s) => <div key={s.name + s.aidYear} style={{ whiteSpace: "nowrap" }}>{s.name} {s.aidYear}</div>)}
                  </td>
                  <td style={num}>{money(r.agi)}</td>
                  <td>
                    <div style={{ width: 130, marginLeft: "auto" }}>
                      <NumIn label={`conversion ${r.taxYear}`} value={inc.conversion} onChange={(v) => setInc(r.taxYear, "conversion", v)} />
                    </div>
                    {!past(r) && r.best?.conv > 0 && <div style={{ fontSize: "var(--fs-small)", color: "var(--accent-teal)", marginTop: 2 }}>Suggested {money(r.best.conv)}</div>}
                  </td>
                  <td style={num}>{r.byStudent.map((b, i) => <div key={b.name + i} style={{ whiteSpace: "nowrap" }}>{r.conv > 0 ? `${money(b.sai0)} → ${money(b.sai1)}` : money(b.sai0)}</div>)}</td>
                  <td style={{ ...num, color: r.aidLost > 0 ? "var(--accent-red, #ef4444)" : undefined }}>{money(r.aidLost)}</td>
                  <td>
                    <button type="button" className="sb-edit" id={`college-year-${r.taxYear}`} aria-haspopup="dialog" aria-label={`${r.noIncome ? "Add Income" : "Details"} ${r.taxYear}`}
                      onClick={() => setOpenYear(r.taxYear)}>{r.noIncome ? "Add Income" : "Details"}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button type="button" className="sb-edit" style={{ marginTop: 6 }} disabled={!hasIncome(incomeFor(years[0]))} onClick={copyDown}>
          Copy {years[0]} Income To Every Year
        </button>
        {bracketTopFor && (
          <div style={{ marginTop: 8, color: "var(--text-secondary)" }}>
            {totBest.conv > 0
              ? <>Suggested: convert {money(totBest.conv)} over these years, about {money(totBest.saving)} less than converting it later at {laterPct}%.</>
              : rows.every((r) => past(r) || r.noIncome) ? <>Suggested: add income to see a suggestion.</>
              : <>Suggested: no conversion in these years. Each dollar would cost more in tax and lost aid than {laterPct}% later.</>}
          </div>
        )}
        {tot.conv > 0 && (
          <div style={{ marginTop: 8, color: "var(--text-secondary)" }}>
            Converting {money(tot.conv)} in these years costs {money(tot.tax)} in tax and {money(tot.aid)} in aid:{" "}
            <strong>{Math.round(((tot.tax + tot.aid) / tot.conv) * 100)}¢ per dollar</strong>. Worth converting if your tax rate
            later is above {(((tot.tax + tot.aid) / tot.conv) * 100).toFixed(1)}%.
          </div>
        )}
      </div>

      <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.5 }}>
        <button type="button" className="sb-edit" onClick={() => setAidHelpOpen(true)}>How The Student Aid Index Works</button>{" "}
        Federal SAI, 2027-28 formula. Aid lost assumes the school meets full need: it is the drop in
        cost of attendance minus SAI (a negative SAI counts as zero), so a family whose SAI is already above the cost
        loses nothing. Pell is a standing only; Partial and Minimum use 2026-27 amounts until 2027-28 is published.
        SAI Adjustments means untaxed additions (IRA deductions, tax-exempt interest, untaxed pensions) minus taxable
        grants, education credits and work-study. Fed Tax Paid, if entered, is the total
        tax on your return (Form 1040, line 24), including any conversion you entered for that year.
        CSS Profile schools use their own formula. Tax uses your filing status
        and state from Plan inputs; capital gains are taxed at long-term rates, on top of other income.
      </div>
    </div>
  );
}
