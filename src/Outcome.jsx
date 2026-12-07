import React from 'react';
import './Outcome.css';

/**
 * Outcome states (Vin, 2026-12-07):
 *   ● Lasts   >= 85 of 100
 *   ▬ Tight   70–85
 *   ▼ Runs Out < 70
 * Cutoffs in one exported constant so Vin can change them.
 * Colour never carries the meaning alone — shape + word + count together.
 */
export const OUTCOME_CUTOFFS = {
  lasts: 85,   // >= 85 -> Lasts
  tight: 70,   // >= 70 -> Tight
};

/**
 * Classify a success rate (0–100) into an outcome band.
 * @param {number} rate - Success percentage (0–100)
 * @returns {{band: 'lasts'|'tight'|'out', shape: '●'|'▬'|'▼', word: 'Lasts'|'Tight'|'Runs Out', fillVar: string, textVar: string}}
 */
export function classifyOutcome(rate) {
  if (rate >= OUTCOME_CUTOFFS.lasts) {
    return { band: 'lasts', shape: '●', word: 'Lasts', fillVar: 'var(--lasts-fill)', textVar: 'var(--lasts-text)' };
  }
  if (rate >= OUTCOME_CUTOFFS.tight) {
    return { band: 'tight', shape: '▬', word: 'Tight', fillVar: 'var(--tight-fill)', textVar: 'var(--tight-text)' };
  }
  return { band: 'out', shape: '▼', word: 'Runs Out', fillVar: 'var(--out-fill)', textVar: 'var(--out-text)' };
}

/**
 * Outcome — shape + word + count, e.g. "● Lasts in 86 of 100 Runs".
 * Never "guaranteed". Colour is decorative; meaning is in shape + word.
 */
export function Outcome({ rate, totalRuns = 100, className = '' }) {
  // No rate means nothing has been simulated. Do not fall through to
  // classifyOutcome, which would label it "▼ Runs Out in 0 of N" — a claim
  // about a run that never happened.
  if (rate == null || !Number.isFinite(rate)) {
    return (
      <span
      className={`outcome outcome--none ${className}`.trim()}
      style={{ '--outcome-fill': 'var(--text-muted)', '--outcome-text': 'var(--text-muted)' }}
      data-testid="outcome-none"
    >
      — Not run yet
    </span>
    );
  }

  const { band, shape, word, fillVar, textVar } = classifyOutcome(rate);
  const count = Math.round(rate / 100 * totalRuns);
  const label = band === 'out'
    ? `${shape} ${word} in ${count} of ${totalRuns}`
    : `${shape} ${word} in ${count} of ${totalRuns} Runs`;

  return (
    <span
      className={`outcome outcome--${band} ${className}`.trim()}
      style={{
        '--outcome-fill': fillVar,
        '--outcome-text': textVar,
      }}
      data-testid={`outcome-${band}`}
    >
      {label}
    </span>
  );
}

export default Outcome;
