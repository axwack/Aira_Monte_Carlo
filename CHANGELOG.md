# Changelog

Release notes for Aira. Newest first. Kept in GitHub only; not part of the deployed site.

## 1.4.0 — Your Plan In Plain English

- NEW: Plain English tab. Confirm your inputs, then see where you stand, what moves your plan and your biggest risk. AiRA calculates all of it. No AI, and free.
- NEW: Free table of 2026 and 2027 IRS, Social Security and Medicare limits on the Action Plan tab, each with its official source.
- CHANGED: AI can no longer add cards to the Action Plan. It writes notes on AiRA's cards, and a note with a figure AiRA can't match to your plan is hidden.
- CHANGED: Credits are returned when no AI note can be shown.
- FIXED: Live Updates searched for 2026 only and showed sources typed by the AI. It now covers this year and next, and shows only cards with a link Google returned.
- CHANGED: Credit-based AI runs on one fixed Gemini version, so answers don't change without notice.
- REMOVED: Unused AI chat, health score, Roth and withdrawal-strategy code.

## 1.3.7 — Milestones Zooms To Retirement

- CHANGED: Milestones on the forecast chart now zooms in, from your first checkpoint (or today) to five years after you retire. It starts off, so the chart opens on your whole retirement.
- FIXED: Checkpoints on the chart show their month, not the full note, which covered other labels.

## 1.3.6 — Checkpoints Work Before Retirement

- FIXED: Portfolio Checkpoints now shows Expected and vs Forecast before you retire. Each checkpoint, and today's balance, is compared with where the previous checkpoint should have grown to.
- FIXED: The percentage beside a checkpoint on the forecast chart used today's balance as the yardstick. It now uses the same comparison as the table.
- REMOVED: "Set Plan Balances To This" on checkpoints. It changed every account by the same percentage, which overwrote real balances.

## 1.3.5 — Checkpoints First

- FIXED: Importing a file no longer erases saved checkpoints. If the file and the app both have some, you choose Combine or Replace.
- CHANGED: Portfolio Checkpoints is the first section under the forecast chart. Its header shows the latest entry, and it opens by itself when empty or over 90 days old. New checkpoints start with today's date.
- CHANGED: Check-ins are now called Plan Snapshots. "Set baseline" is now "Set Plan Balances To This".
- CHANGED: Withdrawal Order follows Tax Settings in Assumptions, and Pensions follows Social Security in Income.

## 1.3.4 — Today's Dollars, Billing Fixes

- CHANGED: Spending, guardrails, rent, carve-outs and Social Security are treated as today's dollars and raised to the year they are paid. Success rates for people still working are lower, and more realistic.
- FIXED: Tax brackets stay indexed from 2026 when the calendar moves to 2027.
- FIXED: The average number of guardrail cuts was shown at twice its real value.
- FIXED: Refunding the printable report closes it and no longer removes credits. A chargeback closes it too.
- FIXED: Typing another person's email at checkout no longer opens their account. Repeat buyers keep one account when signed in.
- FIXED: A payment is no longer lost if the server stops midway or Stripe is briefly down, and the payment page closes before its return link expires.
- FIXED: Admin grants work for real customers by email, in any letter case.
- FIXED: Advanced Settings edits (inflation, paths, year range, floor and ceiling) reach the forecast.
- NEW: Links to the latest CPI release and COLA history. Simpler draw rate card.

## 1.3.3 — Dark and Light theme button

- NEW: Dark | Light button in the top bar. Dark stays the default and the choice is remembered.
- FIXED: Bucket titles, chart legends and the 75th percentile figure are easier to read.
- FIXED: On phones the top bar wraps instead of cutting buttons off.

## 1.3.2 — Three Scenarios, College Pass, readable light theme

- NEW: Stress test shows Conservative, Base and Aggressive side by side, filled by Quick check.
- NEW: College Pass ($29 for 365 days) and a /pricing page. The College tab has a preview for visitors without it.
- NEW: Opt-in light theme (add ?theme=brand to the address). The dark theme stays the default.
- CHANGED: Stress cards say Lasts, Tight or Runs Out with a count of runs.
- CHANGED: College tab is shorter, each child can be deleted, and "How This Works" is a dialog.
- CHANGED: Licence is AGPL-3.0 with a published commercial option.
- FIXED: College aid: need is capped at cost of attendance; asset exclusions, student share and Pell tiers applied; college years capped.
- FIXED: ACA premiums are applied in both scenarios, and survivors are aged correctly.
- FIXED: Action Plan and AI answers quote the withdrawal rate at the retirement date.
- FIXED: Fields, dialogs and warnings that were unreadable in the light theme.
- FIXED (billing): two AI requests at once could spend the same credits.

## 1.3.1 — Tax Room limits, IRMAA fixes, FAFSA, billing

- NEW: Tax Room can cap a Roth conversion by income or by tax. "Stop At Income (AGI)" keeps adjusted gross income, conversion included, under a number you enter. "Max Tax To Pay" (the old cash field, still defaulting to your cash) caps the tax. The suggestion fills your target bracket and stops at the first limit, and says which one stopped it.
- NEW: Tax Room FAFSA estimate. Tick "Child In College" to see how much the conversion raises the Student Aid Index for the aid year two years out (2026 income counts for 2028-29). Uses the federal 2027-28 formula; CSS Profile schools use their own.
- FIXED: Tax Room understated the tax and income of a conversion when Social Security was only partly taxable: a conversion makes up to 85 cents more Social Security taxable per dollar. All Tax Room figures now come from the same tax calculation as the plan.
- FIXED: Tax Room's IRMAA-Safe filled the 22% bracket, which for a couple is about $246,000 of MAGI, over the $218,000 IRMAA line. It now stops at the line from age 63.
- FIXED: With cash short, Tax Room scaled the conversion down in a straight line and always converted less than the cash could pay for. It now finds the exact amount.
- FIXED: IRMAA-Safe treated the $218,000 IRMAA line as a taxable-income ceiling, overshooting by the standard deduction (about $33,000 for a couple), in Monte Carlo and the yearly schedule.
- FIXED: Monte Carlo ignored the IRMAA guard for 22% and 24% conversion targets, and did not count the extra taxable Social Security a conversion creates when checking the IRMAA line.
- FIXED (billing): one customer record per email; a failed Stripe webhook is retried instead of lost; an AI call that overdraws credits drains the balance to 0 instead of leaving free calls; sign-ins from a merged customer record keep working.
- CHANGED: Help entries no longer show the read time, source and verified date under the title. The IRMAA help entry explains IRMAA-Safe, the guard, MAGI and the Social Security effect.
- KNOWN: The yearly schedule (engine) still sizes IRMAA-capped conversions before the Social Security effect, and the Roth Conversions tab and the schedule size IRMAA-Safe differently before age 63. Both are with the engine owner.

## 1.3.0 — Home screen: the inputs come first

- CHANGED: Plan basics is at the top of the left side, right under Configure. The five main inputs show next to your answer on a first run.
- CHANGED: The Net Worth chart is shorter (320px, was 540px), so the cards under the tabs stay on screen.
- FIXED: The info icon on the Portfolio projection chart did nothing when clicked. It opens a short explanation now.

## 1.2.150 — design pass: colors and sizes come from theme tokens, status dots, Stress Lab fixes

- CHANGED: type sizes use --fs-* tokens; about 750 hard-coded colors now use theme tokens (--chart-N, --tint-*, --text-*), so a theme change is one edit. Eight low-contrast text colors now pass 4.5:1.
- CHANGED: emoji removed from headings, buttons and sub-tabs; status marks are a small colored dot or plain words; labels are sentence case; main and nav landmarks added.
- STRESS LAB: Run is blocked and explained for out-of-range years; a severity change says it cleared the precise result; a pasted list longer than 10 years says it was cut; deltas show in pp.
- ENGINE: a $0-spend plan no longer draws the Guyton-Klinger floor every year.

## 1.2.149 — runMC audit fixes: income nets against total outlay; dead code removed

- FIXED: retirement 'need' now nets SS + rental + other income against base spend AND fixed costs together (max(0, spend+fixedCosts-income)). The old form offset income against base spend only, so a household whose income exceeded base spend still sold assets to cover housing/carveouts/events/healthcare — biasing the success rate DOWN. need / incomeSurplus / remaining-draw now net the same quantity.
- REMOVED dead code in runMC: unused gg/sg/ng growth draws and the unused initWR calibration block (GK uses gkReferenceWR, not initWR). Dropping gg/sg/ng removes 6 rand() draws/path, so headline numbers re-baseline by RNG shift (not a logic change).
- NEXT (audit backlog, not yet done): (1) per-path RNG seed so changing spend by $1 doesn't re-roll later paths / stabilize property tests [mulberry32(seed + i*0x9E3779B1)]; (2) || vs ?? zero-input bug (p.inf=0, abGrowth=0, mortRate=0 fall back to defaults); (3) cash return label-vs-math (cashRealReturn applied nominally; cash earns equity return in accumulation); (4) cost inflation uses deterministic p.inf while spend tracks path inflY; (5) consider block/stationary bootstrap vs current single-year i.i.d. sampling; (6) verify ninety_five_rule y===1 reset, mwRate single-life for couples, RMD_DIV ||15 fallback.

## 1.2.148 — Clearer first run and Forecast: facts live in Plan inputs, what-if sliders in the sidebar; plain headings; keyboard access

- Standalone Configure / Adjust values launcher; Retirement Age, Planning Horizon, US Spending and SS Start Age are edited by the sidebar sliders only
- After the quick estimate, a "We assumed" card lists what was filled in, and the app opens on the retire age the estimate showed
- Forecast tab reordered: chart first, then why and what to do, the age table, assumptions, and checkpoints; the "not covered" warning is one line with details on click
- Checkpoints panel rebuilt (labelled actions, confirm before set baseline); one dollar-basis label naming the retirement year
- Top bar grouped and de-cluttered; Options card uses one toggle and one info icon; switches and pop-ups work from the keyboard; Help opens one topic at a time

## 1.2.147 — Plan inputs consolidation: sidebar Configure button, Start over, and stale Profile pointers now link to the right Plan inputs step

- Sidebar Configure button and Start over (with confirm); countdown shows honest years/months and hides until a real date of birth exists
- Plan inputs gains the Real Estate & Debt step and an inline budget editor in Spending & Expenses; the Analysis view is read-only
- Edit accounts / Edit split open the Current Savings step; Mortgage/Housing row says why it is empty

## 1.2.146 — Life-phase Sector badge is now a clickable InfoModal (all five sectors, current phase marked "You are here"), and the sector age windows are contiguous

- SectorBadge opens the shared InfoModal explaining every sector (age window + tax-and-access regime); the active phase carries a "You are here" pill instead of a wrapping em-dash suffix
- Fixed dead age ranges: sectors now partition the whole age line with no gaps/overlaps (Escape <59½ · Gap 59½-65 · Maneuver 65-73 · Torpedo 73-80 · Legacy 80+). Previously ages 63-65 and 73+ matched no sector and mislabeled as "Sector 1: The Escape"

## 1.2.145 — Guardrails view rebuilt as tabs (Spending Path · Adjustment Events · Across All Scenarios)

- <GuardrailsView>: cross-scenario headline strip stays persistent; sub-tabs split the crowded stack. Spending Path adds the Portfolio line on a 2nd (right) axis for more info; Adjustment Events lists every cut/raise (age, from→to, why); Across All Scenarios expands mc.gkStats into stat cards. Median-path emptiness is explained, not hidden (bad sequences live in the cross-scenario tab)
- Prominent cut/raise triangles (~17x13px)

## 1.2.144 — Uniform info-modal styling + semantic accent palette (INFO_ACCENT) + modal body-text kit (ModalLede/ModalP/Em/ModalNote)

- ONE header template for EVERY info modal, in the shared InfoModal shell: an accent icon badge + the title carrying a 2.5px accent underline over a faint accent hairline. Fix all of them at the source, not per modal
- Semantic accent palette INFO_ACCENT (colors for ideas): method=teal, money=blue, tax=purple, positive=green, risk=amber. Applied to Success-rate method modal (teal), Median Final Balance (blue/money), the Tax Modeling + Non-Resident State Tax modals (purple)
- Fixed the shell's "Got it" button hex-alpha concat bug (accent+"22" produced invalid CSS for var() tokens - the v1.2.112 class of bug) → withAlpha()
- Guardrail cut/raise triangles made prominent (~17x13px, offset clear of the spend line)

## 1.2.143 — Guardrails chart surfaced on the Monte Carlo tab + info-modal cleanup

- Guardrails "Spending Path with Guardrail Adjustments" chart (+ cross-scenario strip) is now discoverable on the Monte Carlo tab, not buried 4 levels deep in Scenarios → Withdrawal Plan. Extracted DeepSeek's chart verbatim into one shared <GuardrailsSpendingPath> rendered by BOTH tabs (rule 8 - one source, no drift); gated via isGuardrailStrategy()
- Fixed a dead MEDIAN FINAL BALANCE ⓘ (was a title=-only span, dead on touch) → real click InfoModal
- Moved the MC-tab "Not financial advice" banner from mid-page (between inputs and the fan chart) to the true bottom, after the chart + band table
- Rich "How this simulation works" modal on the Success Rate ⓘ
- The Success Rate card's "ⓘ How this works" link opens a Chance-of-Success method modal: what it is, the 4-phase method, why probability beats a single projection, a "what the simulation draws from" pool-stats box (real 1928-2025 Damodaran arrays), and the data source
- Describes AiRA's ACTUAL engine: a bootstrap Monte Carlo that draws random years WITH REPLACEMENT, order reshuffled - NOT a sequential historical replay (the past won't repeat in order). Removed the competitor-style filter-by-year table that implied a replay method we don't use
- design-authority verdict (2026-09-24): deleted the duplicate inline "View method & data" card (opened the same modal as the ⓘ - single point of control); kept "Simulation inputs & assumptions" inline as the per-run audit trail (Rule 5)

## 1.2.141 — Guyton-Klinger guardrails Spending Path with Adjustment Events

- New "Spending Path with Guardrail Adjustments" chart on the Withdrawal Plan tab: floor/ceiling bands, prior-vs-actual spend, and a per-year cut/raise marker for every year the guardrail rule fired (deflated to retirement-year dollars). Every series is an engine output on the schedule row (spEntering / spAfterGK / gkFloor / gkCeiling / gkEvent) - the UI applies no guardrail arithmetic of its own (Rule 8)
- runMC now returns mc.gkStats (cutRate / raiseRate / avgCutsPerPath / spend range) counted per path, for the cross-scenario summary
- Added an agent attribution + tamper-evidence registry (agent-marks.json + src/agentMarks.js + scripts/agent-marks.mjs), enforced by src/agentMarks.test.js, so an edit to another agent's region fails the build instead of sliding in
- Added a render smoke test for the guardrails chart (guardrailsChartRender.test.js) - the RothLadder-class gap that engine tests can't catch
