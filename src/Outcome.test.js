/**
 * Outcome — brand rule tests.
 *
 * The three states are shape + word + count. A colour alone never carries the
 * meaning, and the wording never promises ("guaranteed"). Cutoffs are 85 / 70
 * in one exported constant so they are changed in one place.
 *
 * No @testing-library/react in this project, so render through react-dom/client
 * into a jsdom container, matching guardrailsChartRender.test.js.
 */

import React, { act } from "react";
import { createRoot } from "react-dom/client";
import Outcome, { OUTCOME_CUTOFFS, outcomeFor, outcomePercent } from "./Outcome";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderToText(node) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  const text = document.body.textContent || "";
  act(() => { root.unmount(); });
  container.remove();
  document.body.innerHTML = "";
  return text;
}

describe("Outcome cutoffs", () => {
  test("one exported constant holds the 85 / 70 boundaries", () => {
    expect(OUTCOME_CUTOFFS).toEqual({ lasts: 85, tight: 70 });
  });

  test("boundary values fall on the documented side", () => {
    expect(outcomeFor(0.85).key).toBe("lasts");
    expect(outcomeFor(0.84).key).toBe("tight");
    expect(outcomeFor(0.7).key).toBe("tight");
    expect(outcomeFor(0.69).key).toBe("out");
    expect(outcomeFor(1).key).toBe("lasts");
    expect(outcomeFor(0).key).toBe("out");
  });
});

describe("Outcome wording", () => {
  test("0.86 renders shape + word + count", () => {
    expect(outcomeFor(0.86).text).toBe("Lasts in 86 of 100 Runs");
    expect(outcomeFor(0.86).shape).toBe("●");
    expect(outcomeFor(0.86).word).toBe("Lasts");
  });

  test("0.72 renders Tight", () => {
    expect(outcomeFor(0.72).text).toBe("Tight: 72 of 100");
    expect(outcomeFor(0.72).shape).toBe("▬");
    expect(outcomeFor(0.72).word).toBe("Tight");
  });

  test("0.41 success renders the failing runs, not the successes", () => {
    expect(outcomeFor(0.41).text).toBe("Runs Out in 59 of 100");
    expect(outcomeFor(0.41).shape).toBe("▼");
    expect(outcomeFor(0.41).word).toBe("Runs Out");
  });

  test("1% success is not read as 100%", () => {
    expect(outcomePercent(0.01)).toBe(1);
    expect(outcomeFor(0.01).text).toBe("Runs Out in 99 of 100");
    expect(renderToText(<Outcome rate={0.41} totalRuns={3000} />)).toContain("Runs Out in 1770 of 3000");
  });
  test("out-of-range and invalid input is handled, not rendered", () => {
    expect(outcomeFor(1.4).count).toBe(100);
    expect(outcomeFor(-0.03).count).toBe(0);
    expect(outcomeFor(undefined)).toBeNull();
    expect(outcomeFor("nope")).toBeNull();
  });

  test("no state ever says guaranteed", () => {
    for (let pct = 0; pct <= 100; pct++) {
      const o = outcomeFor(pct / 100);
      expect(o.text.toLowerCase()).not.toContain("guaranteed");
    }
  });

  test("every state carries a shape and a word, so colour is never alone", () => {
    [outcomeFor(0.95), outcomeFor(0.75), outcomeFor(0.05)].forEach((o) => {
      expect(o.shape.length).toBeGreaterThan(0);
      expect(o.word.length).toBeGreaterThan(0);
    });
  });
});

describe("Outcome component", () => {
  test("mounts and prints the full line", () => {
    const text = renderToText(<Outcome rate={0.86} />);
    expect(text).toContain("●");
    expect(text).toContain("Lasts in 86 of 100 Runs");
  });

  test("renders nothing for a missing rate instead of a misleading zero", () => {
    expect(renderToText(<Outcome rate={null} />)).toBe("");
  });

  test("totalRuns scales the count without changing the band", () => {
    const text = renderToText(<Outcome rate={0.86} totalRuns={3000} />);
    expect(text).toContain("Lasts in 2580 of 3000 Runs");
  });
});
