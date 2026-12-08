/**
 * Outcome — the one place a success rate becomes user-facing language.
 *
 * Brand rule: every outcome carries shape + word + colour together, and a
 * count, never a promise. "Guaranteed" is never used.
 *
 *   <Outcome rate={0.86} />  ->  ● Lasts in 86 of 100 Runs
 *   <Outcome rate={0.72} />  ->  ▬ Tight: 72 of 100
 *   <Outcome rate={0.41} />  ->  ▼ Runs Out in 59 of 100
 *
 * A rate is the success fraction (0..1), as runMC returns it. Cutoffs live in
 * one exported constant so they can be changed in one place.
 */

export const OUTCOME_CUTOFFS = Object.freeze({
  lasts: 85, // >= 85 of 100: plan lasts
  tight: 70, // >= 70 and < 85: tight
});

/** Success fraction (0..1) to an integer percentage, clamped to 0..100. */
export function outcomePercent(rate) {
  if (rate === null || rate === undefined || rate === "") return null;
  const n = Number(rate);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n * 100)));
}

/** Classify a rate into { key, shape, word, text, color }. */
export function outcomeFor(rate) {
  const pct = outcomePercent(rate);
  if (pct === null) return null;

  if (pct >= OUTCOME_CUTOFFS.lasts) {
    return {
      key: "lasts",
      shape: "●",
      word: "Lasts",
      count: pct,
      text: `Lasts in ${pct} of 100 Runs`,
      color: "var(--lasts-text, var(--positive))",
    };
  }
  if (pct >= OUTCOME_CUTOFFS.tight) {
    return {
      key: "tight",
      shape: "▬",
      word: "Tight",
      count: pct,
      text: `Tight: ${pct} of 100`,
      color: "var(--limit-text, var(--accent-gold))",
    };
  }
  return {
    key: "out",
    shape: "▼",
    word: "Runs Out",
    count: pct,
    text: `Runs Out in ${100 - pct} of 100`, // failures; count stays successes
    color: "var(--out-text, var(--negative))",
  };
}

export default function Outcome({ rate, totalRuns = 100, className = "", style, title }) {
  const o = outcomeFor(rate);
  if (!o) return null;
  const total = Number.isFinite(Number(totalRuns)) && Number(totalRuns) > 0
    ? Math.round(Number(totalRuns))
    : 100;
  const count = Math.round((o.count / 100) * total);
  const text = o.key === "tight"
    ? `Tight: ${count} of ${total}`
    : o.key === "lasts"
      ? `Lasts in ${count} of ${total} Runs`
      : `Runs Out in ${total - count} of ${total}`;
  return (
    <span
      className={`outcome outcome-${o.key}${className ? ` ${className}` : ""}`}
      style={{ color: o.color, ...style }}
      data-outcome={o.key}
      title={title}
      aria-label={text}
    >
      <span className="outcome-shape" aria-hidden="true">
        {o.shape}
      </span>
      <span className="outcome-text">{text}</span>
    </span>
  );
}
