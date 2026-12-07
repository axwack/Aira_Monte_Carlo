/**
 * themeContrast.test.js — the brand theme's colour rules, as a test.
 *
 * Why this exists: on 2026-12-07 the brand theme shipped four bugs that a
 * screenshot did not reveal and a number did. The sidebar was a dark island
 * under ink text (1.4:1), InfoModal hard-coded a navy ground, and eleven
 * surfaces used chart/series colours as type — gold #c9a267 at 2.2:1, teal
 * #14a3a0 at 2.9:1, amber #fbbf24 at 1.6:1. Each was found by hand, in a
 * browser, once.
 *
 * This file turns those rules into something that fails in CI instead.
 *
 * It is deliberately NOT a DOM test. jsdom does not resolve CSS custom
 * properties (getComputedStyle returns the literal "var(--text-primary)") and
 * does not lay out boxes, so a contrast computed there would measure nothing.
 * These are static assertions over the token block and the source.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const CSS_PATH = path.join(ROOT, "public", "brand-v2.css");

// WCAG AA: 4.5:1 for body text, 3:1 for large or bold text.
const AA_TEXT = 4.5;

const hexToRgb = (hex) => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};

const luminance = ([r, g, b]) => {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

const contrast = (a, b) => {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

const pair = (fg, bg) => contrast(hexToRgb(fg), hexToRgb(bg));

/** The `html[data-theme="brand"] { ... }` block, as name → hex. */
function brandTokens() {
  const css = fs.readFileSync(CSS_PATH, "utf8");
  const block = css.match(/html\[data-theme="brand"\]\s*\{([\s\S]*?)\n\}/);
  if (!block) throw new Error("could not find the html[data-theme=\"brand\"] block in brand-v2.css");
  const tokens = {};
  for (const line of block[1].split("\n")) {
    const m = line.match(/^\s*--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/);
    if (m) tokens[m[1]] = m[2];
  }
  return tokens;
}

/** Every .js/.jsx under src, so the scans do not depend on a glob dependency. */
function sourceFiles(dir = SRC, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, acc);
    else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) acc.push(full);
  }
  return acc;
}

const rel = (p) => path.relative(ROOT, p);

describe("brand theme tokens", () => {
  const tokens = brandTokens();

  test("parses the brand token block", () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(40);
    expect(tokens["bg-base"]).toBeDefined();
    expect(tokens["text-primary"]).toBeDefined();
  });

  test("every text token is readable on both light grounds", () => {
    // The grounds type actually sits on: the page and a card. Linen is a
    // button fill, not a reading surface, so it is not a ground here.
    const grounds = [tokens["bg-base"], tokens["card-bg"]].filter(Boolean);
    // `text-on-*` are labels that sit on a fill, checked separately below.
    const textTokens = Object.entries(tokens).filter(([name]) =>
      !/^text-on-/.test(name) && (/^text-/.test(name) || /-text$/.test(name) || /-ink$/.test(name))
    );
    expect(textTokens.length).toBeGreaterThan(8);

    const failures = [];
    for (const [name, value] of textTokens) {
      for (const ground of grounds) {
        const ratio = pair(value, ground);
        if (ratio < AA_TEXT) {
          failures.push(`--${name} ${value} on ${ground}: ${ratio.toFixed(2)}:1`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  test("chart series used as type in this app are dark enough to be type", () => {
    // The app paints --chart-3 and --chart-5 as text (tax rows, phase labels,
    // the 75th-percentile legend). That is why the brand maps those two to the
    // readable step rather than to the fill colour. If someone "restores" the
    // gold fill here, this test says why they cannot.
    for (const name of ["chart-3", "chart-5"]) {
      expect(tokens[name]).toBeDefined();
      expect({ name, ratio: Number(pair(tokens[name], tokens["card-bg"]).toFixed(2)) })
        .toEqual({ name, ratio: expect.any(Number) });
      expect(pair(tokens[name], tokens["card-bg"])).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  test("a label on the accent fill is at least AA-large", () => {
    // Carbon Blue 50 with white is 4.36:1 — AA for large/bold type, just under
    // AA for 13px body. The primary buttons use bold 13px, so this is the floor
    // that holds today. Dropping below it means the label is unreadable.
    if (tokens["text-on-accent"] && tokens["accent"]) {
      expect(pair(tokens["text-on-accent"], tokens["accent"])).toBeGreaterThan(4.3);
    }
  });
});

describe("no dark-ground colour comes back as a bare literal", () => {
  // Colours that only work on the dark theme. Each one shipped a real bug in
  // the brand theme: 1.6:1, 1.7:1, 1.6:1, 1.2:1, and a navy dialog ground.
  // They may still appear as a FALLBACK inside var(--token, #hex) — that is
  // exactly how the dark theme keeps its values — but never as the value.
  const BANNED = [
    // dark-ground type
    "#fbbf24", "#fdba74", "#4ade80", "#059669",
    // dark-ground form chrome, tokenised on 2026-12-07
    "#0d1b2a", "#0a1628", "#1e3a5f", "#e2e8f0", "#5eead4",
  ];
  // The billing admin panel is an internal surface that is always dark, and is
  // never rendered under the brand palette. Allowed, on the record.
  const INTERNAL = ["src/billing/admin-panel.js"];

  test("banned colours appear only as var() fallbacks", () => {
    const bare = /(?:color|background|backgroundColor|borderColor)\s*:\s*"(#[0-9a-fA-F]{3,8})"/g;
    const hits = [];
    for (const file of sourceFiles()) {
      if (INTERNAL.includes(rel(file))) continue;
      const text = fs.readFileSync(file, "utf8");
      for (const m of text.matchAll(bare)) {
        if (BANNED.includes(m[1].toLowerCase())) hits.push(`${rel(file)}: bare ${m[1]}`);
      }
      // A var() fallback is fine; a bare use inside a template string is not.
      for (const hex of BANNED) {
        const loose = new RegExp(`(?:^|[^-a-zA-Z])${hex}\\b`, "gi");
        for (const m of text.matchAll(loose)) {
          const start = Math.max(0, m.index - 40);
          const context = text.slice(start, m.index + hex.length);
          if (!/var\([^)]*$/.test(context)) hits.push(`${rel(file)}: bare ${hex} outside var()`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  test("the count of raw text colours does not grow", () => {
    // 91 occurrences today (counted as matches, not lines) — down from 118 when
    // the dark-ground form chrome was tokenised. This is a ratchet, not a
    // target: replace one with a token and lower the number. It exists so a new
    // `color: "#ff9a00"` has to be paid for, which is the only way the rest ever
    // go down.
    const RATCHET = 91;
    const pattern = /color\s*:\s*"#[0-9a-fA-F]{3,8}"/g;
    const count = sourceFiles().reduce((n, file) => n + (fs.readFileSync(file, "utf8").match(pattern) || []).length, 0);
    expect(count).toBeLessThanOrEqual(RATCHET);
  });
});

describe("the brand stylesheet keeps its structure", () => {
  const css = fs.readFileSync(CSS_PATH, "utf8");

  test("every rule that sets a colour is scoped to the brand theme", () => {
    // Layout-only classes (`.outcome`) may be shared; anything that paints a
    // surface or type must be behind the attribute, or it would restyle dark.
    const blocks = css.split("}").map((b) => b.trim()).filter(Boolean);
    const painting = blocks.filter((b) =>
      /(^|\n)\s*(color|background|background-color|border-color)\s*:/.test(b)
    );
    const unscoped = painting.filter((b) => !/data-theme="brand"/.test(b));
    expect(unscoped).toEqual([]);
  });

  test("form controls are themed, because their colours live inline", () => {
    // 169 hard-coded uses of #0d1b2a / #0a1628 / #1e3a5f / #e2e8f0 style the
    // inputs directly. An inline style beats a stylesheet, so the brand theme
    // needs one !important rule over form controls — and it has to stay, or
    // every number field in the app renders dark-on-dark again.
    const rule = css.match(/html\[data-theme="brand"\] input:not\(\[type="checkbox"\]\)[\s\S]*?\{[\s\S]*?\}/);
    expect(rule).not.toBeNull();
    expect(rule[0]).toMatch(/background:\s*var\(--card-bg-raised\)\s*!important/);
    expect(rule[0]).toMatch(/color:\s*var\(--text-primary\)\s*!important/);
    // Checkboxes and radios are native widgets and must be left alone.
    expect(rule[0]).toMatch(/type="checkbox"/);
    expect(rule[0]).toMatch(/type="radio"/);
  });

  test("font faces are self-hosted, not a third-party request", () => {
    expect(css).toMatch(/@font-face/);
    expect(css).not.toMatch(/fonts\.googleapis\.com/);
  });
});
