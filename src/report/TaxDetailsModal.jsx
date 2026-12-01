import { filingStatusAt } from "../engine/ages.js";
import { InfoModal } from "../InfoModal.jsx";
import { fmtDollar } from "../App";

/*#C0558*/
export function TaxDetailsModal({ r, p, dollarBasis, open, onClose }) {
  if (!r) return null;
  const money = (v) => fmtDollar(Math.round(Number(v) || 0));
  const monthly = (v) => fmtDollar(Math.round((Number(v) || 0) / 12));
  const mfj = filingStatusAt(p, r.age) !== "single";
  const stateLabel = p?.twoHousehold ? "Non-resident (no state tax)" : (p?.stateOfResidence || "NJ");

  const totInc   = Number(r.totInc) || 0;          // ordinary income (excludes LTCG)
  const magi     = Number(r.magi) || 0;            // totInc + realized gain
  const gain     = Number(r.realizedGain) || 0;
  const fedTax   = Number(r.fedTax) || 0;
  const ltcgTax  = Number(r.ltcgTax) || 0;
  const niit     = Number(r.niit) || 0;
  const stateTax = Number(r.stateTax) || 0;
  const irmaa    = Number(r.irmaa) || 0;
  const penalty  = Number(r.earlyPenalty) || 0;
  // Decomposition of the published fedTax (see header note) — never negative.
  const fedOrdinary = Math.max(0, fedTax - ltcgTax - niit);
  const totalLoaded = fedTax + stateTax + irmaa + penalty;
  // Gross income actually RECEIVED this year (spendable), summed from the same
  // source rows shown below — excludes the Roth conversion amount, which is an
  // internal pre-tax→Roth transfer, not spendable income (its tax IS in
  // totalLoaded). "After tax" = what you keep = gross received − total tax, the
  // basis the reference tool uses (Gross − Tax = After-Tax). MAGI was the wrong
  // base: a Roth-funded year (MAGI ≈ 0) showed ≈ $0 after-tax while the retiree
  // actually spent from tax-free Roth.
  const grossIncome = (Number(r.rmd) || 0) + (Number(r.fromPretax) || 0) + (Number(r.fromTaxable) || 0)
    + (Number(r.fromRoth) || 0) + (Number(r.ss) || 0) + (Number(r.annuityRental) || 0) + (Number(r.otherIncome) || 0);
  const afterTax    = grossIncome - totalLoaded;
  // SS inclusion, straight off the row's own two figures.
  const ssPct = (Number(r.ss) || 0) > 0 ? Math.round((Number(r.taxSS) || 0) / Number(r.ss) * 100) : 0;

  const section = { background: "var(--row-highlight)", border: "1px solid var(--tint-white-08)", borderRadius: 9, padding: 14, marginBottom: 12 };
  const secHead = { fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--text-faint)", marginBottom: 10 };
  const tbl = { width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-label)" };
  const thC = { textAlign: "right", color: "var(--text-faint)", fontWeight: 700, fontSize: "var(--fs-small)", padding: "4px 6px", borderBottom: "1px solid var(--tint-white-10)" };
  const tdL = { textAlign: "left", color: "var(--text-secondary)", padding: "5px 6px" };
  const tdR = { textAlign: "right", fontFamily: "var(--font-mono)", color: "var(--text-primary)", padding: "5px 6px", whiteSpace: "nowrap" };
  const balCell = { flex: 1, textAlign: "center", padding: "8px 4px" };
  const balLbl = { fontSize: "var(--fs-small)", color: "var(--text-faint)" };
  const balVal = { fontSize: "var(--fs-body)", fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--text-primary)", marginTop: 3 };

  // Income-source rows, assembled only from row fields. A source with no
  // dollars this year is dropped, so a 2031 RMD-free year doesn't render a
  // column of zeros.
  const sources = [
    r.rmd > 0 && { label: "Pre-Tax — RMD (forced)", amt: r.rmd, treat: "Ordinary income — required by law" },
    r.fromPretax > 0 && { label: "Pre-Tax — discretionary draw", amt: r.fromPretax, treat: "Ordinary income" },
    r.fromTaxable > 0 && { label: "Taxable brokerage", amt: r.fromTaxable, treat: gain > 0 ? `Capital gains on ${money(gain)} of realized gain` : "Cost basis only — no gain realized" },
    r.fromRoth > 0 && { label: "Roth / tax-free", amt: r.fromRoth, treat: "Tax-free — no bracket, SS or IRMAA impact" },
    r.ss > 0 && { label: "Social Security", amt: r.ss, treat: ssPct > 0 ? `${ssPct}% taxable (${money(r.taxSS)} included)` : "Not taxable this year" },
    r.annuityRental > 0 && { label: "Annuity / rental income", amt: r.annuityRental, treat: "Ordinary income" },
    r.otherIncome > 0 && { label: "Other income", amt: r.otherIncome, treat: "As entered" },
    r.conversionAmount > 0 && { label: "Roth conversion (above)", amt: r.conversionAmount, treat: `Ordinary income — adds ${money(r.conversionTax)} to this year's tax` },
  ].filter(Boolean);

  // Federal bracket fill — walk taxable income across THIS year's own indexed
  // bracket array (r.fedBrackets, straight from the engine's yearTax). Per
  // bracket, amount = overlap of [lo,hi] with [0, taxableIncome] and tax =
  // amount × rate — the exact same arithmetic progTax runs, so the column sums
  // to the engine's fedOrdinary. No bracket table or inflation factor is
  // rebuilt here (Rule 8): if the engine changed the ladder, this follows.
  const fedBr = Array.isArray(r.fedBrackets) ? r.fedBrackets : [];
  const ti    = Number(r.taxableIncome) || 0;
  const bracketFill = [];
  for (const b of fedBr) {
    if (ti <= b.lo) break;
    const amt = Math.min(ti, b.hi) - b.lo;
    bracketFill.push({ rate: b.rate, lo: b.lo, hi: b.hi, amt, tax: Math.round(amt * b.rate) });
  }
  const marginalPct  = Math.round((Number(r.marginalBracket) || 0) * 100);
  const deduction    = Number(r.deduction) || 0;
  const effOnTaxable = ti > 0 ? (fedOrdinary / ti) * 100 : 0;
  const bracketColor = (rate) => rate <= 0.12 ? "#22c55e" : rate <= 0.24 ? "var(--accent-gold)" : "#f87171";

  return (
    <InfoModal
      title={`Tax Calculation Details — Age ${r.age} (${r.yr})`}
      accent="var(--accent-teal)"
      maxWidth={760}
      bodyMaxHeight="62vh"
      open={open}
      onClose={onClose}
    >
      {/* Header — who, which rules, and the one number that matters */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>
          Age {r.age} · {mfj ? "Married filing jointly" : "Single"} · {stateLabel}
          {dollarBasis ? ` · ${dollarBasis}` : ""}
        </div>
        <div style={{ border: "1px solid var(--positive)", borderRadius: 8, padding: "6px 12px", textAlign: "right", background: "rgba(16,185,129,0.07)" }}>
          <div style={{ fontSize: "var(--fs-h2)", fontWeight: 700, color: "var(--positive)", fontFamily: "var(--font-mono)" }}>{money(afterTax)}</div>
          <div style={{ fontSize: "var(--fs-small)", color: "var(--positive)" }}>After tax</div>
        </div>
      </div>

      {/* 1. Portfolio balances — end-of-year, per bucket, from the row */}
      <div style={section}>
        <div style={secHead}>Portfolio Balances (end of {r.yr})</div>
        <div style={{ display: "flex", gap: 6 }}>
          <div style={balCell}><div style={balLbl}>Pre-Tax</div><div style={balVal}>{money(r.pretaxEnd)}</div></div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-07)" }}><div style={balLbl}>Roth</div><div style={{ ...balVal, color: "var(--accent-purple)" }}>{money(r.rothEnd)}</div></div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-07)" }}><div style={balLbl}>Taxable</div><div style={{ ...balVal, color: "var(--accent-gold)" }}>{money(r.taxableEnd)}</div></div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-07)" }}><div style={balLbl}>Cash</div><div style={{ ...balVal, color: "var(--chart-5)" }}>{money(r.cashEnd)}</div></div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-10)" }}><div style={balLbl}>Total</div><div style={balVal}>{money(r.totalPort)}</div></div>
        </div>
      </div>

      {/* 2. Income sources — annualized and monthly, with the treatment applied */}
      <div style={section}>
        <div style={secHead}>Income Sources</div>
        <table style={tbl}>
          <thead><tr><th style={{ ...thC, textAlign: "left" }}>Source</th><th style={thC}>Annualized</th><th style={thC}>Monthly</th><th style={{ ...thC, textAlign: "left" }}>Tax Treatment</th></tr></thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.label}>
                <td style={tdL}>{s.label}</td>
                <td style={tdR}>{money(s.amt)}</td>
                <td style={{ ...tdR, color: "var(--text-muted)" }}>{monthly(s.amt)}</td>
                <td style={{ ...tdL, fontSize: "var(--fs-small)", color: "var(--text-muted)" }}>{s.treat}</td>
              </tr>
            ))}
            <tr>
              <td style={{ ...tdL, fontWeight: 700, color: "var(--text-primary)", borderTop: "1px solid var(--tint-white-12)" }}>Total gross income</td>
              <td style={{ ...tdR, fontWeight: 700, borderTop: "1px solid var(--tint-white-12)" }}>{money(grossIncome)}</td>
              <td style={{ ...tdR, color: "var(--text-muted)", borderTop: "1px solid var(--tint-white-12)" }}>{monthly(grossIncome)}</td>
              <td style={{ ...tdL, fontSize: "var(--fs-small)", color: "var(--text-faint)", borderTop: "1px solid var(--tint-white-12)" }}>Received this year{r.conversionAmount > 0 ? " (excl. Roth conversion transfer)" : ""}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 3. How the taxable base was arrived at */}
      <div style={section}>
        <div style={secHead}>How This Year's Taxable Income Is Calculated</div>
        <table style={tbl}>
          <tbody>
            <tr><td style={tdL}>Ordinary income (pre-tax draws + RMD + taxable SS + rental/other)</td><td style={tdR}>{money(totInc)}</td></tr>
            <tr><td style={tdL}>+ Realized long-term capital gains</td><td style={tdR}>{money(gain)}</td></tr>
            <tr>
              <td style={{ ...tdL, fontWeight: 700, color: "#86efac", borderTop: "1px solid rgba(134,239,172,0.3)" }}>= MAGI (AGI before deductions)</td>
              <td style={{ ...tdR, fontWeight: 700, color: "#86efac", borderTop: "1px solid rgba(134,239,172,0.3)" }}>{money(magi)}</td>
            </tr>
            {r.stdDedYr != null && (
              <tr><td style={tdL}>− Deductions applied in {r.yr} (standard + senior bonus)</td><td style={tdR}>−{money(r.stdDedYr)}</td></tr>
            )}
            <tr><td style={{ ...tdL, fontWeight: 700, color: "var(--text-primary)", borderTop: "1px solid var(--tint-white-12)" }}>= Taxable income</td><td style={{ ...tdR, fontWeight: 700, borderTop: "1px solid var(--tint-white-12)" }}>{money(r.taxableIncome)}</td></tr>
          </tbody>
        </table>
        <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.6, marginTop: 8 }}>
          {r.stdDedYr != null
            ? `Marginal bracket this year: ${Math.round((r.marginalBracket || 0) * 100)}%${r.bracketTopYr != null ? ` · bracket top ${money(r.bracketTopYr)} in ${r.yr} dollars` : ""}. Bracket tops are inflation-indexed, which is why this year's ceiling is above today's published figure — compare TAXABLE income against it, not the gross draw.`
            : `Marginal bracket this year: ${Math.round((r.marginalBracket || 0) * 100)}%. The deduction and bracket ceiling for this year aren't stored on a row without a Roth conversion, so only the resulting taxable income is shown here — it is the engine's own figure, not a re-derivation.`}
        </div>
      </div>

      {/* 4. The tax calculation itself */}
      <div style={section}>
        <div style={secHead}>Tax Calculation</div>
        <table style={tbl}>
          <tbody>
            <tr><td style={tdL}>Federal tax on ordinary income</td><td style={tdR}>{money(fedOrdinary)}</td></tr>
            <tr><td style={tdL}>Federal long-term capital gains tax{ltcgTax === 0 && gain > 0 ? " (0% bracket — gain fits under the threshold)" : ""}</td><td style={tdR}>{money(ltcgTax)}</td></tr>
            <tr><td style={tdL}>Net investment income tax (NIIT 3.8%)</td><td style={tdR}>{money(niit)}</td></tr>
            <tr><td style={tdL}>State tax ({p?.twoHousehold ? "not applied — non-resident" : (p?.stateOfResidence || "NJ")}{p?.stateOfResidence === "NJ" && (Number(r.taxSS) || 0) > 0 && !p?.twoHousehold ? " — SS exempt" : ""})</td><td style={tdR}>{money(stateTax)}</td></tr>
            <tr>
              <td style={tdL}>Medicare IRMAA surcharge <span style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)" }}>(from {r.yr - 2} MAGI — 2-yr lookback)</span></td>
              <td style={tdR}>{money(irmaa)}</td>
            </tr>
            {penalty > 0 && (
              <tr><td style={{ ...tdL, color: "#f87171" }}>Early-withdrawal penalty (IRC §72(t), 10%) — a separate additional tax</td><td style={{ ...tdR, color: "#f87171" }}>{money(penalty)}</td></tr>
            )}
            <tr>
              <td style={{ ...tdL, fontWeight: 700, color: "var(--text-primary)", borderTop: "1px solid var(--tint-white-12)" }}>= Total tax{r.earlyPenalty > 0 ? " (incl. penalty)" : ""}</td>
              <td style={{ ...tdR, fontWeight: 700, borderTop: "1px solid var(--tint-white-12)" }}>{money(totalLoaded)}</td>
            </tr>
            <tr>
              <td style={{ ...tdL, color: "var(--text-muted)" }}>Effective rate on {money(magi)} of income <span style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)" }}>(federal + state, excl. IRMAA &amp; penalty)</span></td>
              <td style={{ ...tdR, color: "var(--text-muted)" }}>{((Number(r.effectiveRate) || 0) * 100).toFixed(1)}%</td>
            </tr>
            <tr><td style={{ ...tdL, fontWeight: 700, color: "var(--positive)" }}>= After tax</td><td style={{ ...tdR, fontWeight: 700, color: "var(--positive)" }}>{money(afterTax)}</td></tr>
          </tbody>
        </table>
      </div>

      {/* 5. Federal Tax Bracket Analysis — how taxable income stacks across the
             year's inflation-indexed brackets. Bar + table sum to fedOrdinary. */}
      {bracketFill.length > 0 && ti > 0 && (
        <div style={section}>
          <div style={secHead}>Federal Tax Bracket Analysis</div>
          <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.55, marginBottom: 10 }}>
            Income ranges are inflation-adjusted to {r.yr}. Compare your <strong>taxable</strong> income ({money(ti)}) against them — the IRS widens brackets each year, so this year's ranges sit above today's published figures.
          </div>
          <div style={{ display: "flex", height: 26, borderRadius: 6, overflow: "hidden", marginBottom: 6, background: "var(--tint-white-05)" }}>
            {bracketFill.map((f) => (
              <div key={f.rate} title={`${Math.round(f.rate * 100)}% bracket — ${money(f.amt)} taxed here`} style={{ width: `${(f.amt / ti) * 100}%`, background: bracketColor(f.rate), display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-small)", fontWeight: 700, color: "#04120a", minWidth: 24 }}>
                {Math.round(f.rate * 100)}%
              </div>
            ))}
          </div>
          <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", marginBottom: 12 }}>Your taxable income: {money(ti)}</div>
          <table style={tbl}>
            <thead><tr><th style={{ ...thC, textAlign: "left" }}>Tax Rate</th><th style={{ ...thC, textAlign: "left" }}>Income Range ({r.yr} $)</th><th style={thC}>Amount in Bracket</th><th style={thC}>Tax</th></tr></thead>
            <tbody>
              {bracketFill.map((f) => (
                <tr key={f.rate}>
                  <td style={{ ...tdL, color: bracketColor(f.rate), fontWeight: 700 }}>{Math.round(f.rate * 100)}%</td>
                  <td style={tdL}>{money(f.lo)} – {f.hi === Infinity ? "no ceiling" : money(f.hi)}</td>
                  <td style={tdR}>{money(f.amt)}</td>
                  <td style={tdR}>{money(f.tax)}</td>
                </tr>
              ))}
              <tr>
                <td style={{ ...tdL, fontWeight: 700, color: "var(--text-primary)", borderTop: "1px solid var(--tint-white-12)" }}>Total</td>
                <td style={{ ...tdL, color: "var(--text-muted)", borderTop: "1px solid var(--tint-white-12)" }}>{bracketFill.length} bracket{bracketFill.length === 1 ? "" : "s"} filled</td>
                <td style={{ ...tdR, fontWeight: 700, borderTop: "1px solid var(--tint-white-12)" }}>{money(ti)}</td>
                <td style={{ ...tdR, fontWeight: 700, borderTop: "1px solid var(--tint-white-12)" }}>{money(fedOrdinary)}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ marginTop: 10, background: "rgba(139,92,246,0.08)", border: "1px solid rgba(139,92,246,0.25)", borderRadius: 8, padding: "10px 12px" }}>
            <div style={{ fontSize: "var(--fs-small)", fontWeight: 700, color: "var(--accent-purple)", marginBottom: 6 }}>◇ Key Insights</div>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
              Marginal tax rate (top bracket reached): <strong style={{ color: "var(--text-primary)" }}>{marginalPct}%</strong><br />
              Effective rate on taxable income: <strong style={{ color: "var(--text-primary)" }}>{effOnTaxable.toFixed(1)}%</strong>
              {deduction > 0 && (<><br />Tax saved from deductions: <strong style={{ color: "var(--positive)" }}>~{money(Math.round(deduction * (Number(r.marginalBracket) || 0)))}</strong> <span style={{ color: "var(--text-faint)" }}>({money(deduction)} deduction × {marginalPct}% marginal)</span></>)}
            </div>
          </div>
        </div>
      )}

      {/* 6. Monthly summary — the same Gross − Tax = After-Tax identity as the
             reference tool, per month. All three are ÷12 of figures above; the
             identity holds because afterTax is defined as grossIncome − totalLoaded. */}
      <div style={section}>
        <div style={secHead}>Monthly Summary</div>
        <div style={{ display: "flex", gap: 6 }}>
          <div style={balCell}>
            <div style={balLbl}>Gross Income</div>
            <div style={balVal}>{monthly(grossIncome)}</div>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", marginTop: 2 }}>{money(grossIncome)}/yr</div>
          </div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-07)" }}>
            <div style={balLbl}>Tax</div>
            <div style={{ ...balVal, color: "#f87171" }}>−{monthly(totalLoaded)}</div>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", marginTop: 2 }}>−{money(totalLoaded)}/yr</div>
          </div>
          <div style={{ ...balCell, borderLeft: "1px solid var(--tint-white-10)" }}>
            <div style={balLbl}>After-Tax</div>
            <div style={{ ...balVal, color: "var(--positive)" }}>{monthly(afterTax)}</div>
            <div style={{ fontSize: "var(--fs-small)", color: "var(--text-faint)", marginTop: 2 }}>{money(afterTax)}/yr</div>
          </div>
        </div>
      </div>

      {/* Disclosures — every total above shows what it was built from */}
      <div style={{ fontSize: "var(--fs-small)", color: "var(--text-muted)", lineHeight: 1.65, borderTop: "1px solid var(--tint-white-08)", paddingTop: 10 }}>
        <div style={{ marginBottom: 6 }}>
          <strong style={{ color: "var(--text-secondary)" }}>What's inside these numbers.</strong>{" "}
          {Number(r.ss) > 0
            ? `Social Security is ${ssPct}% taxable this year (${money(r.taxSS)} of ${money(r.ss)})${r.landmines?.ssTorpedo ? " — the SS torpedo is active, meaning provisional income crossed the threshold where 85% becomes taxable" : ""}. `
            : "Social Security is not being taxed this year. "}
          {irmaa > 0
            ? `IRMAA is charged this year because your ${r.yr - 2} MAGI exceeded the base Medicare tier; this year's income affects premiums in ${r.yr + 2}. `
            : "No IRMAA surcharge this year. "}
          {gain > 0 && ltcgTax === 0
            ? `The realized gain of ${money(gain)} fell inside the 0% long-term capital gains bracket, so no federal tax is due on it. `
            : ""}
          {r.rothReserveBroken ? `The Roth emergency reserve was breached this year. ` : ""}
        </div>
        <div>
          These are model estimates from the same tax engine that produced the schedule row above — a second, independent calculation is never run for this panel.
          State tax is an estimate; actual liability depends on items not modeled here (itemized deductions, credits, local taxes). Consult a qualified tax professional.
        </div>
      </div>
    </InfoModal>
  );
}
