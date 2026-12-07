import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Outcome, { classifyOutcome, OUTCOME_CUTOFFS } from './Outcome.jsx';
import './Outcome.css';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderToText(node) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  const text = document.body.textContent || '';
  act(() => { root.unmount(); });
  container.remove();
  document.body.innerHTML = '';
  return text;
}

describe('OUTCOME_CUTOFFS', () => {
  test('exports the two cutoffs Vin set', () => {
    expect(OUTCOME_CUTOFFS).toEqual({ lasts: 85, tight: 70 });
  });
});

describe('classifyOutcome', () => {
  test('>= 85 -> lasts', () => {
    expect(classifyOutcome(85)).toEqual({ band: 'lasts', shape: '●', word: 'Lasts', fillVar: 'var(--lasts-fill)', textVar: 'var(--lasts-text)' });
    expect(classifyOutcome(100)).toEqual({ band: 'lasts', shape: '●', word: 'Lasts', fillVar: 'var(--lasts-fill)', textVar: 'var(--lasts-text)' });
    expect(classifyOutcome(86)).toEqual({ band: 'lasts', shape: '●', word: 'Lasts', fillVar: 'var(--lasts-fill)', textVar: 'var(--lasts-text)' });
  });

  test('70-84 -> tight', () => {
    expect(classifyOutcome(70)).toEqual({ band: 'tight', shape: '▬', word: 'Tight', fillVar: 'var(--tight-fill)', textVar: 'var(--tight-text)' });
    expect(classifyOutcome(84)).toEqual({ band: 'tight', shape: '▬', word: 'Tight', fillVar: 'var(--tight-fill)', textVar: 'var(--tight-text)' });
    expect(classifyOutcome(72)).toEqual({ band: 'tight', shape: '▬', word: 'Tight', fillVar: 'var(--tight-fill)', textVar: 'var(--tight-text)' });
  });

  test('< 70 -> out (Runs Out)', () => {
    expect(classifyOutcome(0)).toEqual({ band: 'out', shape: '▼', word: 'Runs Out', fillVar: 'var(--out-fill)', textVar: 'var(--out-text)' });
    expect(classifyOutcome(41)).toEqual({ band: 'out', shape: '▼', word: 'Runs Out', fillVar: 'var(--out-fill)', textVar: 'var(--out-text)' });
    expect(classifyOutcome(69)).toEqual({ band: 'out', shape: '▼', word: 'Runs Out', fillVar: 'var(--out-fill)', textVar: 'var(--out-text)' });
  });
});

describe('Outcome component', () => {
  test('renders Lasts with shape, word, count', () => {
    const text = renderToText(<Outcome rate={86} />);
    expect(text).toContain('● Lasts in 86 of 100 Runs');
  });

  test('renders Tight with shape, word, count', () => {
    const text = renderToText(<Outcome rate={72} />);
    expect(text).toContain('▬ Tight in 72 of 100 Runs');
  });

  test('renders Runs Out with shape, word, count', () => {
    const text = renderToText(<Outcome rate={41} />);
    expect(text).toContain('▼ Runs Out in 41 of 100');
  });

  test('custom totalRuns', () => {
    const text = renderToText(<Outcome rate={50} totalRuns={200} />);
    expect(text).toContain('▼ Runs Out in 100 of 200');
  });

  test('never renders the word "guaranteed"', () => {
    const text = renderToText(<Outcome rate={100} />);
    expect(text.toLowerCase()).not.toContain('guaranteed');
  });
});

describe('Outcome with no rate', () => {
  test('null rate renders a not-run state, not a Runs Out verdict', () => {
    const text = renderToText(<Outcome rate={null} />);
    expect(text).toContain('Not run yet');
    expect(text).not.toContain('Runs Out');
  });

  test('undefined rate renders a not-run state', () => {
    const text = renderToText(<Outcome rate={undefined} />);
    expect(text).toContain('Not run yet');
  });

  test('NaN rate renders a not-run state rather than throwing', () => {
    const text = renderToText(<Outcome rate={NaN} />);
    expect(text).toContain('Not run yet');
  });
});
