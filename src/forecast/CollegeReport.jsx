import React from "react";
import ReactDOM from "react-dom";
import { lognormalConversionRange } from "./collegeAid";

/**
 * Printable College aid and Roth conversion analysis (part of the College Pass).
 * Rendered in a portal on <body> so print CSS can hide the app with one rule
 * (`body > *:not(.college-print)`) instead of restoring a deep ancestor chain.
 */
const money = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;
const pct = (r) => (r == null ? "–" : `${(r * 100).toFixed(1)}%`);

const BODY_CSS = `
.college-body { font-family: var(--font-sans, Arial, Helvetica, sans-serif); color: #0f172a; }
.college-body h1 { font-size: 22px; margin: 0 0 4px; }
.college-body h2 { font-size: 15px; margin: 22px 0 6px; border-bottom: 2px solid #0d9488; padding-bottom: 3px; }
.college-body p, .college-body li { font-size: 12px; line-height: 1.5; margin: 4px 0; }
.college-body .cp-meta { font-size: 11px; color: #475569; }
.college-body .cp-answer { font-size: 16px; font-weight: 700; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 6px; padding: 10px 12px; margin: 12px 0; }
.college-body table { width: 100%; border-collapse: collapse; margin: 6px 0; }
.college-body th, .college-body td { border: 1px solid #cbd5e1; padding: 3px 5px; font-size: 10px; text-align: right; }
.college-body th:first-child, .college-body td:first-child, .college-body .cp-left { text-align: left; }
.college-body .cp-foot { margin-top: 24px; font-size: 10px; color: #475569; display: flex; justify-content: space-between; }
`;

const CSS = `
.college-print { position: fixed; inset: 0; z-index: 1000; overflow: auto; background: #fff; color: #0f172a;
  font-family: Arial, Helvetica, sans-serif; }
.college-print .cp-bar { position: sticky; top: 0; display: flex; gap: 8px; justify-content: flex-end; padding: 10px 16px;
  background: #f1f5f9; border-bottom: 1px solid #cbd5e1; }
.college-print .cp-bar button { min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #0d9488; cursor: pointer;
  font-size: 14px; font-weight: 600; background: #fff; color: #0d9488; }
.college-print .cp-bar .cp-primary { background: #0d9488; color: #fff; }
.college-print .cp-page { max-width: 7.5in; margin: 0 auto; padding: 24px 16px 48px; }
@media print {
  @page { size: letter portrait; margin: 0.5in; }
  body > *:not(.college-print) { display: none !important; }
  .college-print { position: static; overflow: visible; }
  .college-print .cp-bar { display: none; }
  .college-print .cp-page { padding: 0; max-width: none; }
}
`;

/** The analysis itself, with its own styles: used by the printout below and inside the main report. */
export function CollegeAnalysisBody({ rows, children, household, laterPct, bracket, firstYear, currentAge }) {
  const live = rows.filter((r) => r.taxYear >= firstYear);
  const thisYear = rows.find((r) => r.taxYear === firstYear);
  const best = thisYear?.best || { conv: 0, saving: 0 };
  const bestBreakEven = best.conv > 0 ? laterPct / 100 - best.saving / best.conv : null;
  const typed = live.filter((r) => r.conv > 0);
  const tot = typed.reduce((t, r) => ({ conv: t.conv + r.conv, tax: t.tax + r.convTax, aid: t.aid + r.aidLost }), { conv: 0, tax: 0, aid: 0 });
  const lastYear = rows.length ? rows[rows.length - 1].taxYear : null;
  // Range of outcomes: the suggestion for this year, else the conversions entered.
  const subject = best.conv > 0
    ? { conv: best.conv, cost: (laterPct / 100) * best.conv - best.saving, label: `the suggested ${money(best.conv)} for ${firstYear}` }
    : tot.conv > 0 ? { conv: tot.conv, cost: tot.tax + tot.aid, label: `the ${money(tot.conv)} you entered` } : null;
  const years = Math.max(1, 75 - (currentAge || 50));   // until required withdrawals start at 75
  const range = subject ? lognormalConversionRange({ ...subject, laterRate: laterPct / 100, years }) : null;

  return (
    <div className="college-body">
      <style>{BODY_CSS}</style>
        <h1>College Aid And Roth Conversion Analysis</h1>
        <div className="cp-meta">Prepared {new Date().toLocaleDateString()} · Federal Student Aid Index, 2027-28 formula · Illustrative, not tax or financial advice</div>

        <h2>The Answer For {firstYear}</h2>
        {thisYear ? (
          <>
            <div className="cp-answer">
              {thisYear.noIncome ? `No answer yet: add your ${firstYear} income in the College tab.`
                : best.conv > 0
                ? `Convert ${money(best.conv)} in ${firstYear}. It pays off if your tax rate later is above ${pct(bestBreakEven)}.`
                : `No conversion in ${firstYear} saves money at a ${laterPct}% later tax rate.`}
            </div>
            <p>
              Your {firstYear} income sets the Student Aid Index (SAI) for {thisYear.students.map((s) => `${s.name} ${s.aidYear}`).join(" and ")}.
              With no conversion your SAI is {money(thisYear.sai0)}. Converting now costs the tax plus the need-based aid a higher SAI takes away;
              leaving the money in the IRA costs your later tax rate (you entered {laterPct}%) when you take it out. The suggestion fills no further
              than the top of the {Math.round(bracket * 100)}% bracket.
            </p>
          </>
        ) : (
          <p>{firstYear} income does not count for any FAFSA year you entered, so college aid does not limit this year&apos;s conversion.</p>
        )}

        {tot.conv > 0 && (
          <>
            <h2>The Conversions You Entered</h2>
            <p>
              Converting {money(tot.conv)} costs {money(tot.tax)} in tax and {money(tot.aid)} in aid, {pct((tot.tax + tot.aid) / tot.conv)} per dollar.
              It pays off if your tax rate later is above {pct((tot.tax + tot.aid) / tot.conv)}.
            </p>
          </>
        )}

        <h2>Year By Year</h2>
        <table>
          <thead>
            <tr><th>Tax Year</th><th className="cp-left">Counts For</th><th>AGI</th><th>SAI Before</th><th>SAI After</th><th>Aid Lost</th><th>Tax</th><th>Conversion</th><th>Break-Even Rate</th><th>Suggested</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.taxYear}>
                <td>{r.taxYear}</td>
                <td className="cp-left">{r.students.map((s) => `${s.name} ${s.aidYear}`).join(", ")}</td>
                <td>{money(r.agi)}</td><td>{money(r.sai0)}</td><td>{money(r.sai1)}</td>
                <td>{money(r.aidLost)}</td><td>{money(r.convTax)}</td><td>{money(r.conv)}</td>
                <td>{pct(r.breakEven)}</td>
                <td>{r.taxYear < firstYear ? "Year Ended" : r.best ? money(r.best.conv) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {lastYear != null && <p>Income from {lastYear + 1} on no longer counts for FAFSA. Conversions from then on cost tax only.</p>}

        <h2>Children And Household</h2>
        <table>
          <thead><tr><th>Name</th><th>First Fall</th><th>Years</th><th>Cost Of Attendance / Year</th></tr></thead>
          <tbody>{children.map((c, i) => <tr key={i}><td>{c.name}</td><td>{c.start}</td><td>{c.years}</td><td>{money(c.coa)}</td></tr>)}</tbody>
        </table>
        <p>Family size {household.familySize}; parents&apos; cash and investments {money(household.assets)}; business net worth {money(household.businessNetWorth)}.
        {household.benefits ? " A federal benefit was reported, so assets are not counted." : ""}</p>

        {range && (
          <>
            <h2>Range Of Outcomes If The Tax Comes From Savings</h2>
            <p>
              For {subject.label}: converting costs {money(subject.cost)} now. If you don&apos;t convert, that money stays in savings, where part
              of each year&apos;s gain goes to tax, and the IRA is taxed at {laterPct}% when you take it out. Simulated over 2,000 market paths with
              lognormal yearly returns (6% average, 15% volatility, 15% tax on savings gains), {years} years until required withdrawals start at 75:
            </p>
            <table>
              <thead><tr><th>Advantage Of Converting In {years} Years</th><th>Poor Markets (10th)</th><th>Typical (Median)</th><th>Strong Markets (90th)</th><th>Paths Where Converting Wins</th></tr></thead>
              <tbody><tr><td className="cp-left">Future dollars</td><td>{money(range.p10)}</td><td>{money(range.p50)}</td><td>{money(range.p90)}</td><td>{Math.round(range.winShare * 100)}%</td></tr></tbody>
            </table>
            <p>Both accounts earn the same return in each path, so markets alone don&apos;t pick a winner; the yearly tax on savings gains and your later tax rate do.</p>
          </>
        )}

        <h2>Why Growth Alone Does Not Change The Answer</h2>
        <p>
          A Roth conversion grows tax-free, but the money it costs today would also have grown. If both earn the same return, the years cancel out:
          converting wins only when your tax rate later is higher than the break-even rate above.
        </p>
        <h2>What Tips It Toward Converting</h2>
        <ul>
          <li>A higher tax rate later: required minimum distributions, a surviving spouse filing single, or heirs in high brackets.</li>
          <li>Paying the tax from savings outside the IRA, whose returns would otherwise be taxed every year.</li>
          <li>Roth benefits not counted here: no required withdrawals, and tax-free money for heirs.</li>
          <li>Aid that is partly loans rather than grants: losing a loan costs less than losing a grant.</li>
        </ul>
        <h2>What This Leaves Out</h2>
        <ul>
          <li>Aid lost assumes the school meets full need. Merit aid does not depend on the SAI.</li>
          <li>CSS Profile schools use their own formula. Pell amounts for 2027-28 are not yet published.</li>
          <li>The 2027-28 federal tables are used for every year until newer ones are published.</li>
        </ul>
        <div className="cp-foot"><span>AiRA College Planner</span><span>Illustrative</span></div>
    </div>
  );
}

export default function CollegeReport({ onClose, ...analysis }) {
  return ReactDOM.createPortal(
    <div className="college-print" role="dialog" aria-modal="true" aria-label="College Analysis">
      <style>{CSS}</style>
      <div className="cp-bar">
        <button type="button" className="cp-primary" onClick={() => window.print?.()}>Print / Save As PDF</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <div className="cp-page"><CollegeAnalysisBody {...analysis} /></div>
    </div>,
    document.body
  );
}
