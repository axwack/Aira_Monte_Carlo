import React from "react";
import { formatMoney } from "../report/PrintReport.jsx";
import { PEER_SOURCE, compareToPeers } from "./compare.js";

/** "How Do You Compare?" page of the paid report. Uses the report's own print styles. */
export default function CompareSection({ plan, age, rate }) {
  const c = compareToPeers(plan, age);
  return (
    <section className="pr-section pr-row">
      <h2>How Do You Compare?</h2>
      {rate != null && (
        <p><strong>Your plan lasts in {rate < 1 ? Math.min(99, Math.round(rate * 100)) : 100} of 100 simulated markets.</strong> That is the number to plan around. The comparison below shows how your savings rank, not whether they will last.</p>
      )}
      {!c ? <p>The survey groups here start at age 25, so there is no comparison for your age.</p> : (
        <>
          <table>
            <thead><tr><th>Measure</th><th>You</th><th>Typical</th><th>Where You Stand</th></tr></thead>
            <tbody>
              <tr><td>Net Worth</td><td>{formatMoney(c.netWorth.yours)}</td><td>{formatMoney(c.netWorth.typical)}</td><td>{c.netWorth.words}</td></tr>
              <tr><td>Retirement Accounts</td><td>{formatMoney(c.retirement.yours)}</td><td>{formatMoney(c.retirement.typical)}</td><td>{c.retirement.words}</td></tr>
              <tr><td>Share In Stocks</td><td>{c.stocks.yours}%</td><td>{c.stocks.typical}%</td><td>{c.stocks.own} of 100 own any stocks. Among those, the middle half hold {c.stocks.low}% to {c.stocks.high}%.</td></tr>
            </tbody>
          </table>
          <p className="pr-note">
            Compared with {c.who}, from {c.families} surveyed families. &ldquo;Typical&rdquo; is the middle household; for stocks, the middle household that owns any.
            Ranks are ranges because a survey this size is not exact. Survey figures are in 2025 dollars, so a recent rise in prices or markets can make your rank look a little high.
          </p>
          <p className="pr-note">
            {c.extrasEntered
              ? "Your net worth includes the vehicles, businesses and other debts you entered, because the survey counts them."
              : "The survey counts vehicles, businesses and debts such as cards and car loans. You have not entered any, so your rank may be off. Add them on the Net Worth tab."}
            {" "}Your share in stocks is the setting in your plan. This is a comparison, not a recommendation to change anything.
          </p>
          <p className="pr-note">Source: {PEER_SOURCE}</p>
        </>
      )}
    </section>
  );
}
