# AiRA brand v2 — the theme layer

The app ships two palettes: the original dark UI, and an opt-in light palette built on the brand kit. This page is
the working reference: what the tokens are, which rules make them hold together, and how to check a screen without
guessing.

## Switching

Three ways in, all setting the same thing:

| Route | How |
|---|---|
| In the app | **Dark \| Brand** in the top toolbar, between Feedback and Buy me a coffee |
| URL | `?theme=brand` (also accepts `light` / `dark`) |
| Stored choice | `localStorage.aira_theme` — the selector writes it, so a reload keeps the palette |

`public/index.html` reads the URL and the stored value **before first paint** and sets `<html data-theme="brand">`,
which is what avoids a dark flash on reload. `brand-v2.css` is loaded for everyone; nothing in it applies unless
that attribute is present, so the dark theme is untouched by construction.

## Where it lives

- `public/brand-v2.css` — the brand tokens (`html[data-theme="brand"]`) and every brand-scoped override.
- `src/App.jsx` — the dark defaults, as a `:root` token block plus the component stylesheet.
- `src/InfoModal.jsx` — the shared dialog shell, which reads `--card-bg-raised`.

## Tokens

Surfaces and text are the ordinary set: `--bg-base`, `--card-bg`, `--card-bg-raised`, `--card-border`, `--divider`,
`--text-primary`, `--text-secondary`, `--text-muted`, `--text-faint`.

### Action

| Token | Value | Use |
|---|---|---|
| `--accent` | `#0f62fe` | Carbon Blue **fill**: buttons, the mark |
| `--accent-text` | `#0043ce` | Blue **as text** (Blue 70) |
| `--text-on-accent` | `#ffffff` | Label sitting on an accent fill |

### Outcomes

`--lasts` / `--lasts-text` (teal), `--out` / `--out-text` (red), `--limit` / `--limit-text` (gold). Fill for marks,
`-text` for type.

### Natural

The warm material ramp. It exists so a secondary control has a quiet surface instead of a second primary or a
block of ink.

| Step | Value | Name |
|---|---|---|
| `--natural-50` | `#faf7f1` | paper |
| `--natural-100` | `#f2ede3` | washi |
| `--natural-200` | `#e7e0d2` | linen |
| `--natural-300` | `#d8cfc0` | stone |
| `--natural-400` | `#c3b8a5` | sand |
| `--natural-500` | `#a99e8c` | clay |
| `--natural-700` | `#6f6555` | bark |
| `--natural-900` | `#3b342a` | umber |

Semantic aliases: `--surface-natural`, `--surface-natural-raised`, `--border-natural`, `--text-on-natural`,
`--text-on-natural-muted`, and the secondary-button pair `--btn-alt-bg / --btn-alt-ink / --btn-alt-border`.

### Form chrome and chart axes

The app's inputs, selects and chart axes were built dark-first: 169 hard-coded uses of `#0d1b2a` / `#0a1628`
(ground), `#1e3a5f` (border, axis stroke) and `#e2e8f0` (ink). All of them now read a token with the dark value as
the fallback, so the dark theme is unchanged and the brand theme gets:

| Token | Value | Use |
|---|---|---|
| `--field-bg` | `#ffffff` | input, select and textarea ground |
| `--field-border` | `#d5dbe5` | their border, and chart axis lines |
| `--field-ink` | `#1f2638` | their text |
| `--field-accent` | `#0b6f6d` | accent text inside a field |
| `--chart-axis` | `#c3cbd8` | Recharts axis stroke |
| `--pretax-fill` | `#0ea5e9` | the Pre-Tax stacked bar |

`var()` also works inside an SVG presentation attribute (`stroke="var(--chart-axis)"`), which is why the axis
lines could be tokenised rather than left as literals. Verified in a browser, not assumed.

### Chart series that double as text

`--chart-3` and `--chart-5` are used for bars **and** for type in this app, so the brand maps them to their
readable step (`#7f6028` gold, `#0b6f6d` teal). `--chart-3-text` is kept as an alias for call sites that want to
be explicit. `--chart-1-text` exists for the same reason.

### Warnings

`--warn-text` `#8a6a2f` and `--warn-soft` `#7f6028` replace the dark-ground amber (`#fbbf24`) and orange
(`#fdba74`) in the brand theme. `--sky-text` `#0369a1` does the same for the Pre-Tax sky blue.

## Rules

1. **Base colours are fills. `*-text` variants are the only values allowed as text on the Cool White ground.**
   Carbon Blue 50, teal `#14a3a0` and gold `#c9a267` all fail as type on light. This rule was already in the file
   for teal and gold; Carbon Blue was the one missing its variant.
2. **Natural is a surface.** Never a text colour, never the accent. Teal stays "lasts", red stays "runs out", gold
   stays "limit". A neutral that starts doing double duty as a status colour is how a palette stops meaning
   anything.
3. **A hard-coded colour is a theme bug.** If a component sets `background: "#0f1729"` or `color: "#fbbf24"`, it
   works in the dark theme and breaks the moment the palette flips. Use a token, with the dark value as the
   fallback: `var(--token, currentValue)`.
4. **Measure, don't eyeball.** Three of the defects fixed on 2026-12-07 were invisible in a screenshot and obvious
   in a number.

## Checking a screen

1. `npm start`, open the app, switch the toolbar to **Brand**.
2. Run the Monte Carlo so the result views are populated.
3. Walk Net Worth, Forecast, Analysis, Action Plan and Plan inputs.
4. For a measurement rather than an opinion, run a contrast audit in the console: walk every leaf element with
   text, composite its effective background from its ancestors, and flag anything under 4.5:1 (3:1 for text ≥18.66px
   or ≥14px bold).

As of 2026-12-07 that audit reports **zero failures on all five main tabs** in the brand theme.

## Known gaps

- **`aira-brand-v2/tokens.json` (the video and print source of truth) is not in this repository.** The natural ramp
  and the corrected chart steps exist only in `public/brand-v2.css`; the other file needs the same values or the
  two will drift.
- **The DOM audit is still manual; the token rules are not.** `src/themeContrast.test.js` runs in CI and covers the
  token layer: text tokens against both light grounds, the chart series this app paints as text, the banned
  dark-ground literals, a ratchet on raw text colours, and rule scoping. What it cannot do is walk a rendered
  page — jsdom resolves neither CSS variables nor layout — so the tab-by-tab sweep above stays a manual step when
  a component's own colours change.
- **The remaining 91 raw text colours.** The dark-ground chrome is tokenised, but other one-off colours
  (`#0ea5e9` sky, `#c084fc` purple, assorted greens) are still literals. The test ratchets the count so it cannot
  grow; it does not shrink it.
- **Not yet swept:** modals other than `InfoModal` (Help, Year End), the Analysis sub-tabs, and the printable Report.
- **The dark theme was not re-measured** with the same rigour. Its surfaces are translucent, and compositing them
  correctly needs a different approach than the light one.

## Decision log

| Date | Decision |
|---|---|
| 2026-12-07 | Sidebar restyled light in the brand theme; it had stayed dark while text tokens turned to ink |
| 2026-12-07 | Natural ramp added; `Run Sensitivity` and `Run Three Scenarios` moved to it, and their fills moved from inline styles into classes so `:hover` and `:disabled` work |
| 2026-12-07 | `InfoModal` moved from a hard-coded `#0f1729` to `--card-bg-raised`; every dialog in the app inherited the bug |
| 2026-12-07 | Contrast sweep: 11 failures fixed, `--chart-3` and `--chart-5` darkened at the token level |
| 2026-12-07 | The token rules became `src/themeContrast.test.js`; it found seven `#fbbf24` uses in `about.js` on its first run |
| 2026-12-07 | 169 dark-ground form-chrome literals tokenised, plus 13 SVG axis strokes; a scoped `!important` rule themes any control the inline styles miss |
