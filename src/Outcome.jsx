/**
 * Outcome — the one place a success rate becomes user-facing language.
 *
 * Brand rule: every outcome carries shape + word + colour together, and a
 * count, never a promise. "Guaranteed" is never used.
 *
 *   <Outcome rate={0.86} />  ->  ● Lasts in 86 of 100 Runs
 *   <Outcome rate={72} />    ->  ▬ Tight: 72 of 100
 *   <Outcome rate={41} />    ->  ▼ Runs Out in 41 of 100
 *
 * A rate may be a fraction (0.86) or a percentage (86). Cutoffs live in one
 * exported constant so they can be changed in one place.
 */

export const OUTCOME_CUTOFFS = Object.freeze({
  lasts: 85, // >= 85 of 100: plan lasts
  tight: 70, // >= 70 and < 85: tight
});

/** Normalise 0..1 or 0..100 into an integer percentage, clamped to 0..100. */
export function outcomePercent(rate) {
  if (rate === null || rate === undefined || rate === "") return null;
  const n = Number(rate);
  if (!Number.isFinite(n)) return null;
  const pct = n <= 1 ? n * 100 : n;
  return Math.max(0, Math.min(100, Math.round(pct)));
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
    text: `Runs Out in ${pct} of 100`,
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
      : `Runs Out in ${count} of ${total}`;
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
