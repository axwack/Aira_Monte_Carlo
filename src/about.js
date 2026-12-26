// AiRA About Content
// Edit this file to update the About modal — no JSX required.

export const ABOUT_ME = {
  name:    "TiredToRetire.com/AiRA",
  tagline: "Investor · Builder · Freedom Seeker",
  // 2–4 sentences. Plain text only.
  bio: "I built AiRA because I couldn't find a retirement planner that spoke the language of a real DIY investor — one that accounts for rental income, Roth conversions, sequence-of-returns risk, and the nuance of spending less abroad. This tool is the one I wished existed when I started planning my own exit. I share everything I learn about financial independence and early retirement on my channel — subscribe if you want the unfiltered version.",
  // Set url: "" to hide a link entirely.
  links: [
    { icon: "▶️", label: "YouTube Channel",  url: "https://youtube.com/@vincentplansfreedom" },
    { icon: "", label: "Instagram",       url: "https://www.instagram.com/tiredtoretire/" },
    { icon: "☕", label: "Buy me a coffee",    url: "https://buymeacoffee.com/vincentplansfreedom" },
    { icon: "", label: "Email me",           url: "mailto:tiredtoretire@gmail.com" },
  ],
};

// Special thanks — people who took the time to find something wrong and say
// so precisely.
//
// Display-only. Keep it to a real contribution — "gave feedback" doesn't
// count, finding a defect nobody else saw does. `handle` is whatever the
// person uses publicly; don't add real names, emails, or anything they
// haven't published themselves.
export const ABOUT_THANKS = {
  intro: "AiRA is better because people took the time to tell me what was wrong with it — precisely, with the numbers, and usually more than once. Named here with thanks.",
  people: [
    {
      handle: "u/garylapointe",
      url:    "",
      note:   ""
    },
    {
      handle: "u/beckers666",
      url:    "",
      note:   ""
    },
    {
      handle: "topshot.rhit",
      url:    "",
      note:   ""
    },
    {
      handle: "u/BakerParticular8705",
      url:    "",
      note:   ""
    }
  ],
};

export const ABOUT_PRODUCT = {
  name:        "AiRA Freedom Financial",
  tagline:     "A DIY retirement planner built for the modern retiree.",
  // Shown at the top of the "How It Works" tab as orientation text.
  intro: "AiRA simulates thousands of possible retirement futures so you can stress-test your plan before you need it. Here's how the key pieces fit together — start with your profile, run the Monte Carlo, then use the withdrawal table to inspect individual years.",
  description: "AiRA runs 3,000 stochastic Monte Carlo paths using 99 years of S&P 500 data and 50 years of bond returns, layered with real historical inflation. Every dollar on screen is traceable to a formula — no magic numbers, no black boxes. It models 10 withdrawal strategies, Roth conversion optimization, IRMAA cliffs, RMDs, rental income reliability, healthcare shocks, and a Blanchett spending smile. The deterministic schedule and MC engine are kept in sync so your year-by-year plan always matches the probabilistic output.",
  bullets: [
    "3,000-path Monte Carlo with bootstrap historical returns",
    "10 withdrawal strategies (GK, Fixed %, VPW, CAPE, Endowment, and more)",
    "Roth conversion explorer with bracket-fill optimization",
    "Property rental income, IRMAA, RMDs, and healthcare shock modeling",
    "Deterministic year-by-year withdrawal schedule",
    "Solo Mode for out-of-state / abroad spending scenarios",
    "Export / import JSON profiles — your data stays local",
  ],
};

// Feature explanations shown in the Help modal (HelpButton in App.jsx).
//
// group: one of "Getting Started" | "Withdrawal Strategies" |
// "Your Properties" | "Reading the Charts" (or any new label you add — it
// auto-creates a section).
//
// Add a new entry here to add a new card. Order within a group follows the
// array order below.
export const ABOUT_FEATURES = [
  // ── Getting Started ──────────────────────────────────────
  {
    id:    "first-plan",
    group: "Getting Started",
    icon:  "",
    title: "Your First Plan in 5 Steps",
    keywords: ["first plan", "getting started", "start", "sliders", "run", "simulation", "result", "beginner"],
    body:  "<p class='help-lede'>Answer four questions, run the simulation, and read one number. You can have a first answer in about a minute, then refine it.</p><h3 class='help-sub'>1. Answer Four Questions</h3><p class='help-p'>On the opening screen, move the four sliders: your current age, what you have saved so far, what you add each year, and what you want to spend in retirement. Then choose <strong>See Your Real Numbers</strong>.</p><h3 class='help-sub'>2. Check What AiRA Assumed</h3><p class='help-p'>The quick estimate is a rule of thumb. The full simulation also needs a few things you did not enter, so the <strong>We assumed</strong> box in the left panel lists them, for example a birth date, which accounts your savings sit in, and a Social Security amount and start age. Press <strong>Change</strong> next to any that are wrong.</p><h3 class='help-sub'>3. Set Your Plan Basics</h3><p class='help-p'>The <strong>Plan basics</strong> panel holds five settings: Retire Age, Plan to Age, US Annual Spend, Annual Savings and SS Claim Age. Move a slider or type a value. Your spending target is an after-tax figure; see <em>Spending Numbers Are AFTER Tax</em>.</p><figure><img src='/help/first-plan-basics.png' alt='The Plan basics panel with sliders for retire age, plan to age, US annual spend, annual savings and SS claim age.'><figcaption>The Plan basics panel, at the top of the left sidebar.</figcaption></figure><h3 class='help-sub'>4. Run the Simulation</h3><p class='help-p'>Press <strong>Run Monte Carlo</strong> in the left panel. AiRA replays your plan through 3,000 simulated market histories. Change an input and the results go stale until you run it again.</p><h3 class='help-sub'>5. Read Your Result</h3><p class='help-p'>The big number is <strong>Success to Age</strong>: the share of simulated market histories in which your money lasts to that age. The strip under it adds five more answers: Withdrawal Rate, Money Outlives You, Worst Case, Runs Out and the Stress Test 2000–12. Press <strong>What are these?</strong> beside the strip for what each one means.</p><figure><img src='/help/first-plan-result.png' alt='The result card showing 99.5 percent success to age 85, with the headline strip of withdrawal rate, money outlives you, worst case, runs out and stress test.'><figcaption>The result card and the headline strip, after a run.</figcaption></figure><h3 class='help-sub'>Where to Go Next</h3><p class='help-p'>Net Worth shows the projection, Forecast shows the full range of outcomes, Analysis holds the detailed tools (Roth conversions, withdrawal plan, stress test, buckets and more), and Action Plan turns the result into next steps. <strong>Plan inputs</strong> is where you fill in everything the sliders left out.</p><h3 class='help-sub'>Your Work Is Saved Here</h3><p class='help-p'>AiRA auto-saves your plan in this browser. It is kept on this device, not uploaded. Use <strong>Export</strong> in the top toolbar to keep a copy you can import later.</p>",
    source: "src/App.jsx: opening screen, Plan basics panel, headline strip (checked against the live app)",
    verified: "2026-11-08",
  },
  {
    id:    "after-tax",
    group: "Getting Started",
    icon:  "",
    title: "Spending Numbers Are AFTER Tax",
    keywords: ["after tax","spending target","net spending","take-home","pre-tax","budget"],
    body:  "<p class='help-lede'>The spending target you enter is money you actually get to spend: groceries, travel, insurance. AiRA pays the tax on top of it.</p><h3 class='help-sub'>What AiRA Does With It</h3><p class='help-p'>The engine works out the tax bill on your withdrawals and pulls that amount from the portfolio on top of your target, so the full target still reaches you. If you plan to spend $90,000 and the tax on the year's withdrawals is $11,000, the portfolio gives up $101,000 and you spend $90,000.</p><h3 class='help-sub'>Why It Matters</h3><p class='help-p'>First, when you compare AiRA to a calculator that treats spending as pre-tax, AiRA will look like it needs a bigger portfolio. It is answering a harder, more useful question.</p><p class='help-p'>Second, the withdrawal order matters a lot, because the tax is a real, separate cost. Drawing the same money in a smarter order shrinks that extra draw, year after year.</p>",
    source: "",
    verified: "",
  },
  {
    id:    "solo-mode",
    group: "Getting Started",
    icon:  "",
    title: "Solo Mode",
    keywords: ["solo mode","out-of-state","state income tax","single spending","toggle","budget"],
    body:  "<p class='help-lede'>Solo Mode switches the simulation to your out-of-state spending budget and removes state income tax.</p><h3 class='help-sub'>What Changes</h3><ul><li><strong>Off:</strong> primary spending, plus state tax.</li><li><strong>On:</strong> out-of-state spending, and no state tax.</li></ul><h3 class='help-sub'>What Stays the Same</h3><p class='help-p'>The portfolio withdrawal math (GK guardrails, Fixed %, and the rest) is identical either way. Only the spending target and whether state tax is applied change.</p><h3 class='help-sub'>Where to Set It</h3><p class='help-p'>Set your out-of-state budget in Profile → Spending. If it is left at $0, Solo Mode falls back to your primary spending.</p>",
    source: "",
    verified: "",
  },
  {
    id:    "ss-storage",
    group: "Getting Started",
    icon:  "",
    title: "Social Security Input",
    keywords: ["social security","ss","monthly benefit","annual amount","export","json"],
    body:  "<p class='help-lede'>Enter your Social Security benefit as a monthly amount. AiRA stores it as a yearly amount.</p><h3 class='help-sub'>How It Works</h3><p class='help-p'>The input field shows and accepts monthly dollars. Enter your expected monthly benefit and the app stores it as annual (×12).</p><figure><img src='/help/ss-benefit-field.png' alt='The Social Security Benefit field in Plan Inputs, with 2,000 entered and a per month label.'><figcaption>The Social Security Benefit field in Plan Inputs. It takes dollars per month.</figcaption></figure><h3 class='help-sub'>If Your Export Looks Low</h3><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>If your exported JSON shows a low number like 2742 but you expected $2,742/month, correct it in Profile → Retirement Plan by entering 2742 in the monthly field.</div></div>",
    source: "",
    verified: "",
  },

  // ── Withdrawal Strategies ─────────────────────────────────
  {
    id:    "fixed-strategy",
    group: "Withdrawal Strategies",
    icon:  "",
    title: "Fixed % Withdrawal",
    keywords: ["fixed percentage","withdrawal rate","4% rule","strategy","fixed withdrawal"],
    body:  "<p class='help-lede'>Withdraws a constant percentage of the portfolio each year (default 4%).</p><p class='help-p'>Portfolio draw = rate × portfolio. Social Security and rental income are additive on top — they do NOT reduce the draw.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>This differs from GK, Vanguard, and all other strategies where guaranteed income offsets how much you pull from the portfolio.</div></div>",
    source: "",
    verified: "",
  },
  {
    id:    "gk-strategy",
    group: "Withdrawal Strategies",
    icon:  "",
    title: "Guyton-Klinger Guardrails",
    keywords: ["guyton-klinger","guardrails","gk","spending cuts","withdrawal strategy","inflation"],
    body:  "<p class='help-lede'>Your spending adapts based on portfolio performance.</p><p class='help-p'>If the withdrawal rate climbs above 120% of the initial rate, spending cuts 10% (never below the floor). If it falls below 80%, spending rises 10% (never above the ceiling). Floor = 65% and ceiling = 135% of your target spending.</p><p class='help-p'>Protects against sequence-of-returns risk while letting you spend more in good markets.</p>",
    source: "",
    verified: "",
  },
  {
    id:    "sourcing-vs-schedule-gap",
    group: "Withdrawal Strategies",
    icon:  "",
    title: "Why Do The Sourcing And Schedule Tables Show Different Portfolio End?",
    keywords: ["sourcing table","schedule table","portfolio end","tables differ","withdrawal tables","mismatch"],
    body:  "<p class='help-lede'>The Withdrawal Plan tab has two tables.</p><p class='help-p'>\"Where does each year's spending come from?\" (Sourcing) tracks your real accounts individually — cash, taxable, pre-tax, Roth — and models real Roth conversions. \"How does my chosen strategy pace spending?\" (Schedule) is a simpler view for any strategy other than Smart Waterfall: it tracks your whole portfolio as one number, with one blended growth rate, and doesn't model conversions at all (its Roth Conv. column always reads $0).</p><p class='help-p'>Spending and tax figures are shared between the two, so those always agree. Portfolio End can still differ — one blended rate for everything vs. a different rate per account (with bucket investing active, Bucket 1's low-return cash sleeve widens the gap further).</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>Click the small delta under Portfolio End on the Schedule table for the exact numbers behind that year's gap. Treat the Sourcing table as your real plan; the Schedule table as an approximate illustration of the pacing.</div></div>",
    source: "",
    verified: "",
  },

  // ── Risk & Returns ────────────────────────────────────────
  {
    id:    "equity-weight",
    group: "Risk & Returns",
    icon:  "",
    title: "Equity % — The Two Numbers That Set Your Returns",
    keywords: ["equity percent","stock allocation","returns","asset allocation","stocks","bonds"],
    body:  "<p class='help-lede'>AiRA doesn't ask you to guess a return. You set a stock/bond mix and it derives the return from real history — 98 years (1928-2025) of both S&P 500 and bond results, the same length for each.</p><p class='help-p'>You give it two weights: PRE-RETIREMENT (default 91%) applies while you're still saving, and POST-RETIREMENT (default 70%) applies once you retire. The switch happens at YOUR retirement age. Higher equity while working makes sense because volatility doesn't hurt when you aren't withdrawing; lowering it in retirement is protection against sequence-of-returns risk, where a crash in your first few years does permanent damage because you're selling into it.</p><p class='help-p'>The key thing to understand: equity % sets your volatility as well as your average return. Raise the retirement weight and the median outcome improves while the success rate can FALL, because the bad paths get worse faster than the good paths get better.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>If you want to see that, set post-retirement to 90% and watch the two numbers move in opposite directions.</div></div>",
    source: "",
    verified: "",
  },

  {
    id:    "equity-mechanics",
    group: "Risk & Returns",
    icon:  "",
    title: "Where The Return Numbers Actually Come From",
    keywords: ["return numbers","expected return","equity","stock return","bond return","assumptions"],
    body:  "<p class='help-lede'>The data is Aswath Damodaran's \"Historical Returns on Stocks, Bonds and Bills\" dataset (NYU Stern, updated annually) — the same source Bengen, Kitces, and Pfau cite for retirement-planning research.</p><p class='help-p'>It's real annual returns, year by year: S&P 500 with dividends reinvested, and 10-year US Treasury bonds. No made-up numbers, no smoothing.</p><p class='help-p'>Two different things read it. In the Monte Carlo, each simulated year draws one real historical year at random and blends its S&P return and its bond return by your equity weight — so a 70% weight means 70% of that year's return comes from a real S&P year and 30% from the SAME year's real bond return, not two unrelated random years. Keeping stock and bond returns paired to the same real year is what lets things like 2008's stock crash and bond rally show up together, the way they actually happened.</p><p class='help-p'>Everywhere that isn't random — the year-by-year withdrawal schedule, the Smart Waterfall, the Roth explorer, the accumulation ramp — uses the plain average of that same 98 years, so the deterministic and probabilistic views can't drift apart.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>One thing worth knowing: nothing is clamped or trimmed. Extreme years — 1931's -43.8%, 2008's -36.6% — are left in at full strength, on purpose, because trimming them would understate exactly the bad-case risk a retirement simulator exists to catch.</div></div>",
    source: "",
    verified: "",
  },

  // ── Your Spending ─────────────────────────────────────────
  {
    id:    "spending-smile",
    group: "Your Spending",
    icon:  "",
    title: "What The Spending Smile Actually Does",
    keywords: ["spending smile","spending decline","retirement spending","age","guyton-klinger","real spending"],
    body:  "<p class='help-lede'>Most calculators assume you spend the same amount every year, adjusted for inflation, until you die. Real retirees don't.</p><p class='help-p'>David Blanchett's research (\"Exploring the Retirement Consumption Puzzle\", 2014) found that real spending falls roughly 1% a year through most of retirement, then rises again late in life as healthcare and care costs take over. Plotted, that's a shallow U — the smile: GO-GO years of travel and projects, SLOW-GO years as travel tapers, and NO-GO years where medical costs replace lifestyle costs.</p><p class='help-p'>AiRA models this as a compounding real rate rather than fixed age bands, because bands imply an unrealistic spending cliff on a single birthday. Starting from 1.00 at retirement, spending drifts to about 86% of base by age 80, bottoms near 85% around 85, then climbs back toward 95% by 95 — all in REAL terms, so the dollar figures in your table still rise with inflation.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>Toggle it off in the sidebar to assume flat real spending, which is the more conservative assumption.</div></div>",
    source: "",
    verified: "",
  },

  // ── Your Income ───────────────────────────────────────────
  {
    id:    "pension-types",
    group: "Your Income",
    icon:  "",
    title: "Pensions — Pick The Right Type",
    keywords: ["pension","cola","survivor benefit","pension type","fixed pension","income"],
    body:  "<p class='help-lede'>AiRA models three kinds of pension, and the type matters because they behave completely differently in the engine.</p><p class='help-p'>MONTHLY / ANNUAL is a recurring stream: it reduces what you withdraw each year, and can grow either by a percentage (a COLA) or by a flat dollar amount per year. LUMP SUM is a single payment at a chosen age — it is deposited into an account and compounds from that year forward. CASH BALANCE is an account balance you will roll over, so it defaults to your pre-tax bucket, where it later drives RMDs.</p><div class='help-note help-note--risk'><span class='help-note-icon' aria-hidden='true'>!</span><div>Do NOT enter a lump-sum or cash-balance pension as an ordinary account balance: that puts the money in your plan starting TODAY rather than in the year you actually receive it, overstating years of compounding. Use the type selector on each pension and AiRA routes it correctly.</div></div><p class='help-p'><strong>For couples:</strong> set Whose Income and Survivor Keeps on each monthly pension or other income. If your plan models that person's death, the income pays the share you choose (100%, 75%, 50% or 0%) from the year they die. If you leave it unset, AiRA pays all of it. Pay from a job stops, so choose 0% for that. Your pension paperwork shows which option you have. <strong>A bigger survivor share usually means a smaller check while you are both alive</strong>, so enter the monthly amount that goes with your option.</p>",
    source: "",
    verified: "",
  },

  {
    id:    "windfalls",
    group: "Your Income",
    icon:  "",
    title: "Inheritances & Other One-Off Windfalls",
    keywords: ["inheritance","windfall","one-off","lump sum","gift","extra income"],
    body:  "<p class='help-lede'>A future inheritance, home sale or business exit goes in the ONE-OFF INCOME &amp; WINDFALLS card on the Income step — not under Other Income.</p><p class='help-p'>Other Income is a recurring stream that offsets each year's spending, so anything beyond one year's spending gap would be silently discarded: a $1M inheritance against an $80k gap would lose $920k.</p><p class='help-p'>A windfall is instead DEPOSITED into the account you choose (cash, brokerage, pre-tax or Roth) in the year it arrives, whether that year is before or after you retire, and it compounds from there. Most inheritances are not ordinary income, so leave the taxable box unchecked unless the money arrives as a taxable distribution.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>Windfalls are income, not spending — they never appear under Planned One-Off Expenses.</div></div>",
    source: "",
    verified: "",
  },

  {
    id:    "spousal-survivor-ss",
    group: "Your Income",
    icon:  "",
    title: "Two Social Security Benefits, And What Happens When One Of You Dies",
    keywords: ["spouse","survivor benefit","social security","death","two benefits","widow"],
    body:  `<p class='help-lede'>AiRA models both benefits, not one.</p><p class='help-p'>Enter each person's expected monthly benefit, each person's claim age, and each person's amount at full retirement age — SSA quotes all of these. The FRA amounts are needed for one reason: the <strong>spousal top-up</strong> is 50% of the HIGHER earner's FRA amount, not 50% of the check they actually receive, and delaying past FRA never increases it. So if your spouse's own benefit is below half of your FRA amount, Social Security tops theirs up to that level, and AiRA includes it automatically.<br/><br/>

<strong>Enter your spouse's date of birth.</strong> It is not decoration. Every projection walks one age, so without a birthday for your spouse the app cannot tell when THEIR benefit starts — a spouse ten years younger would be credited with a check a decade before it arrives. Their birthday also drives when they reach Medicare at 65, their own age-65 standard-deduction add-on, and their own RMD age.<br/><br/>

<div class="ttm-flag"><strong>The widow's penalty — the tax hit is usually bigger than the lost benefit.</strong> This is the part that blindsides people. On a first death the survivor keeps the LARGER of the two checks and the smaller one stops. That loss is visible and people plan for it. What they miss is that the survivor now files as Single: the brackets narrow sharply, the standard deduction roughly halves, the IRMAA thresholds halve, and the senior deduction halves — against a portfolio and a required distribution that barely changed. The same income is simply taxed harder, every year, for the rest of their life.</div>

Set "Model the first death" in Profile → Retirement Plan and the Stress Test tab shows a <strong>Widow's penalty</strong> card: your plan run twice, with and without that death, on identical market paths, so the change in success rate is attributable to the death alone rather than to luck. You also choose WHICH of you goes first — it matters more than it sounds. If the survivor is younger, the money has to last until THEIR planning age, not yours, so the plan runs longer and the success rate correctly falls.<br/><br/>

<strong>The survivor's claiming decision is the one place Social Security gives you real flexibility.</strong> Deemed filing — the rule that normally forces you to take the bigger of two benefits — does NOT apply to survivor benefits. The survivor benefit and the survivor's own retirement benefit are independent, so they can be claimed at different ages and switched between. Two consequences:<br/><br/>

• A survivor benefit can start at <strong>60</strong>, whereas an own retirement benefit cannot start before 62.<br/>
• A common play is to take the reduced survivor benefit early and let your own benefit grow to 70, then switch — or the reverse, live on your own reduced benefit and switch to an unreduced survivor benefit at full retirement age. Which is better depends on whose benefit is larger; AiRA lets you set the survivor claim age and compare.<br/><br/>

Claiming a survivor benefit before <em>survivor</em> full retirement age (66–67, on a different schedule from retirement FRA) reduces it permanently — 71.5% at 60, rising to 100% at survivor FRA. Permanently means exactly that: reaching FRA later does not restore the full amount. And unlike your own benefit, a survivor benefit earns nothing by waiting past its FRA, so there is never a reason to delay it beyond that point. One genuinely useful asymmetry: any delayed retirement credits the deceased earned DO pass through to the survivor benefit, which is why delaying the higher earner's claim protects the survivor for life.<br/><br/>

<strong>What AiRA does not model here:</strong> the earnings test. If a survivor claims before full retirement age while still working, SSA withholds $1 of benefits for every $2 earned above an annual limit ($24,480 in 2026). AiRA models no wage income, so it cannot apply this — if you plan to keep working, treat an early claim as worth less than the app shows. Get both benefit figures from SSA and have a fee-only advisor check the sequence before anyone files; this is among the highest-stakes claiming decisions there is.</p>`,
    source: "",
    verified: "",
  },

  {
    id:    "pension-guardrails",
    group: "Your Income",
    icon:  "",
    title: "How Pensions Interact With Guardrails",
    keywords: ["pension","guardrails","guyton-klinger","guaranteed income","spending cuts"],
    body:  "<p class='help-lede'>A pension is stable income, so it lowers the share of spending that must come from your portfolio.</p><p class='help-p'>AiRA subtracts it from your target spending before measuring your withdrawal rate, which means a strong pension supports a higher rate on what is left — while the Guyton-Klinger guardrails still protect you in downturns. Critically, that target is RECALCULATED each year against your current income, so a pension rising on schedule is not mistaken for investment outperformance.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>An earlier version compared against a target frozen at retirement, which made a growing pension trigger repeated automatic spending increases; fixed in v1.2.21.</div></div>",
    source: "",
    verified: "",
  },

  // ── Your Properties ───────────────────────────────────────
  {
    id:    "property-income",
    group: "Your Properties",
    icon:  "",
    title: "Property Rental Income",
    keywords: ["rental income","property","real estate","rent","mortgage","airbnb"],
    body:  "<p class='help-lede'>Income entered in each property's Income field flows automatically into all simulations.</p><p class='help-p'>It grows at your Rental Growth Rate and is always included regardless of the Rental Income toggle (which controls separately-entered Airbnb / short-term income). The Rental column in the withdrawal table shows both sources combined.</p>",
    source: "",
    verified: "",
  },

  // ── Reading the Charts ────────────────────────────────────
  {
    id:    "todays-vs-future-dollars",
    group: "Reading the Charts",
    icon:  "",
    title: "Today's Dollars Vs. Future Dollars",
    keywords: ["real dollars","nominal dollars","inflation","today's dollars","future dollars","purchasing power"],
    body:  `<p class='help-lede'>The same pile of money can be written two ways, and the difference is inflation. Neither number is wrong — they answer different questions.</p>

<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px">
  <div style="background:rgba(96,165,250,0.07);border:1px solid rgba(96,165,250,0.2);border-radius:9px;padding:12px 14px">
    <div style="font-size:var(--fs-small);font-weight:700;color:var(--text-primary);margin-bottom:6px">Future dollars</div>
    <div style="font-size:12px;color:#e2e8f0;line-height:1.65">The number that would actually print on a statement in that year. <strong>$3M at age 85 really is $3M on paper.</strong> Economists call this "nominal."</div>
  </div>
  <div style="background:rgba(52,211,153,0.07);border:1px solid rgba(52,211,153,0.2);border-radius:9px;padding:12px 14px">
    <div style="font-size:var(--fs-small);font-weight:700;color:var(--text-primary);margin-bottom:6px">Today's dollars</div>
    <div style="font-size:12px;color:#e2e8f0;line-height:1.65">That same money re-expressed as what it would buy <strong>right now</strong> — the only way to judge whether it's enough, since you already know what things cost today. Economists call this "real."</div>
  </div>
</div>

<div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>Example:</strong> a plan showing $3M at 85 might be worth about $1.4M in today's purchasing power at 2.5% inflation over 30 years.</div></div>

<p class='help-p'><strong>Where to switch:</strong> the "Show in today's dollars" toggle above the charts. AiRA uses these plain terms instead of "real"/"nominal" — every chart and table states which one it's showing so you never have to guess.</p>

<div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>One limit:</strong> the charts begin at your retirement year, so "today's dollars" means retirement-year purchasing power — inflation between now and the day you retire is not stripped out of the balances. Your spending, guardrails, rent and Social Security are entered in today's dollars, and AiRA raises them to the retirement year for you. If you're already retired, the two are the same.</div></div>`,
    source: "",
    verified: "",
  },
  {
    id:    "reassess-trigger",
    group: "Reading the Charts",
    icon:  "",
    title: "Reassess & Trigger Lines",
    keywords: ["reassess line","trigger line","portfolio thresholds","chart lines","guardrail","milestones"],
    body:  "<p class='help-lede'>Two milestone lines on the forecast chart. Turn on <strong>Milestones</strong> to see them.</p><p class='help-p'>Milestones also zooms the chart in, from your first checkpoint (or today) to five years after you retire. Turn it off to see your whole retirement.</p><p class='help-p'>Reassess (amber) is your minimum viable number — when the median path crosses it, the plan works mathematically. Trigger (purple) is your early-exit permission slip — a pre-set number where you retire immediately regardless of your original timeline.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div>Set Trigger higher than Reassess.</div></div>",
    source: "",
    verified: "",
  },
  {
    id:    "check-ins",
    group: "Getting Started",
    icon:  "",
    title: "What Is a Plan Snapshot?",
    keywords: ["plan snapshot","check-in","checkin","progress","snapshot","journal","trend","save"],
    body:  `<p class='help-lede'>A plan snapshot is a dated copy of today's numbers that you can compare with later ones.</p><h3 class='help-sub'>What It Records</h3><p class='help-p'>Your success rate, stress-test rate, portfolio value, spending, retirement age and plan age, and the median ending balance. It does not save your inputs, and it never changes your plan.</p><h3 class='help-sub'>How to Make One</h3><p class='help-p'>Run Monte Carlo, then click <strong>Save Snapshot</strong> in the top toolbar. The app then takes you straight to <strong>Analysis</strong> → <strong>Progress</strong>, where the new plan snapshot is waiting. The button is greyed out until a simulation has run, because a plan snapshot needs a success rate to record.</p><figure><img src='/help/check-in-button.png' alt='The top toolbar with the Save Snapshot button between Report and Export.'><figcaption>The Save Snapshot button, in the top toolbar.</figcaption></figure><h3 class='help-sub'>Where to See Them</h3><p class='help-p'>Plan snapshots live in <strong>Analysis</strong> → <strong>Progress</strong>, which you can open any time. Each plan snapshot is a card there, and once you have two or more, a trend and a first-versus-latest comparison appear. You can rename or delete a plan snapshot there too.</p><div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>Not the same as checkpoints.</strong> A plan snapshot saves what the <em>plan</em> says. A checkpoint records what your <em>real</em> portfolio was on a date and compares it with the forecast. Use plan snapshots to watch your plan change, and checkpoints to see whether you are on track.</div></div><h3 class='help-sub'>Good to Know</h3><p class='help-p'>Plan snapshots are stored in this browser. They are included in a profile export, and importing one adds entries to your journal without overwriting your plan inputs. A good rhythm is one plan snapshot a year, or after any big change to your plan.</p>`,
    source: "",
    verified: "",
  },
    {
    id:    "checkpoints",
    group: "Reading the Charts",
    icon:  "",
    title: "What Are Checkpoints?",
    keywords: ["checkpoint","actual balance","track progress","snapshot","compare to plan"],
    body:  `<p class='help-lede'>Checkpoints let you compare your actual portfolio against AiRA's Monte Carlo projections over time.</p><p class='help-p'>Add a date and portfolio value, and the app instantly shows whether you're ahead, on track, or behind relative to thousands of simulated paths.<br/><br/>
          Each checkpoint is color‑coded:<br/>
          • <span style="color:#10b981;">Green</span> – at or above the median forecast<br/>
          • <span style="color:#fbbf24;">Yellow</span> – between the 25th and 50th percentile<br/>
          • <span style="color:#ef4444;">Red</span> – below the 25th percentile<br/><br/>
          This isn't just a status check. It's the foundation of adaptive distribution planning, a framework championed by financial planner Michael Kitces. Instead of blindly following a withdrawal plan made years ago, you adjust based on how your portfolio is actually performing. If you're in the green, you might spend a little more. In the red, you tighten up. Over time, checkpoints build a living history of your financial journey, turning a static retirement plan into a responsive roadmap. You're not guessing whether you're still on track—you're measuring it, one checkpoint at a time.</p>`,
    source: "",
    verified: "",
     },
    {
    id:    "still-funded-percent",
    group: "Reading the Charts",
    icon:  "",
    title: "What Does “Still Funded %” Actually Mean?",
    keywords: ["still funded","success rate","monte carlo","probability","chance of success","depletion"],
    body:  `<p class='help-lede'>The <strong>Still Funded</strong> column in the Age-by-Age Projection Bands table (Forecast tab, under the fan chart) answers one question per age: <em>in what share of the simulated futures did your accounts still have money at this age?</em></p><p class='help-p'>
          The Monte Carlo replays your exact plan through thousands of alternate market histories — same accounts, same spending rule, same taxes; only the year-by-year sequence of returns and inflation differs, each drawn from roughly a century of real S&amp;P 500, bond, and CPI data. If the table says <strong>96.5% at age 85</strong>, then in 96.5% of those simulated histories your portfolio was still positive at 85. The other <strong>3.5%</strong> are the histories where the portfolio hit zero at some age <em>at or before</em> 85 — the engine marks a path as failed in the first year its four buckets (cash, taxable, pre-tax, Roth) can't cover that year's spending plus taxes. Nearly all failures are <em>sequence-of-returns</em> cases: a 2000-style or 1970s-style stretch of bad markets in your first retirement years, when withdrawals from a shrinking portfolio do permanent damage.<br/><br/>
          <strong style="color:#5eead4;">Two things the failure percentage does NOT mean</strong><br/>
          • <strong>It is not a chance of having zero income.</strong> Social Security, rental, and pension income keep paying in every simulated path — they can't run out in the model. A "failed" path means living on those guaranteed streams alone from the failure age onward, with no portfolio to top them up. Whether that's a catastrophe or a survivable floor depends on how big your guaranteed income is relative to your spending.<br/>
          • <strong>It is not a literal forecast.</strong> It's conditional on the model's assumptions — that historical return patterns repeat in reassembled form, and that the spending rule is followed mechanically. Real retirees adapt. Guardrail strategies (Guyton-Klinger, Smart Waterfall) simulate some of that adaptation by trimming spending in bad markets; the failure paths are the ones where even those cuts weren't enough.<br/><br/>
          <strong style="color:#fbbf24;">How to read it alongside the percentile columns</strong><br/>
          Still Funded tells you how many histories survived; the <strong>10th percentile</strong> column tells you how low things got even among survivors. A 96.5% at 85 with a 10th percentile of $150,000 is a far more fragile plan than the same 96.5% with a 10th percentile of $900,000 — the second has margin, the first is one bad year from joining the 3.5%.<br/><br/>
          <strong style="color:#94a3b8;">Why it differs from the headline success rate</strong><br/>
          The big success number on the Forecast tab is measured at your full plan age (say 90). "Still funded at 85" will always be equal or higher — paths that run out between 85 and 90 count against the headline but not against age 85's row. Watching where the column starts to sag tells you <em>when</em> the risk concentrates, not just whether it exists.<br/><br/>
          <strong style="color:#a78bfa;">◐ "Chance your money outlives you" — the mortality-weighted companion</strong><br/>
          The headline rate assumes you're guaranteed to be alive at your plan age — a deliberately conservative planning stance. But a path that runs dry at 88 only fails <em>you</em> if you're alive at 88, and the SSA odds of that are well below 100%. The purple companion figure under the success rate weights each failed path by the SSA life-table probability (using your sex setting in Profile) of being alive at its failure age — the actuarial "chance the money outlives you" championed by researchers like David Blanchett and Michael Kitces. It's always equal to or higher than the headline. Read them together: the headline is the number to <em>plan</em> with (you can't average yourself with the version of you who died early); the weighted one is the honest answer to "how worried should I actually be?"</p>`,
    source: "",
    verified: "",
     },
    {
    id:    "gk-longevity-paradox",
    group: "Reading the Charts",
    icon:  "",
    title: "Why Smart Waterfall Switches Strategies At Year 15 (The GK Paradox)",
    keywords: ["smart waterfall","strategy switch","year 15","gk paradox","guyton-klinger","longevity"],
    body:  `<p class='help-lede'><strong>Short version:</strong> the original Guyton-Klinger (2006) safe-withdrawal rule has a clause that disables its safety brake when 15 or fewer years remain.</p><p class='help-p'> That clause is great for 75-year-olds with 10 years left — but it does something weird when your <em>entire</em> retirement is 15 years or shorter: the safety brake is never armed at all. AiRA's <strong>Smart Waterfall</strong> strategy fixes that by switching to the Bengen 4% Rule whenever <code>yearsRemaining ≤ 15</code>. The pure "Guyton-Klinger" strategy remains faithful to the published paper, longevity clause and all — pick it explicitly if you want the original behavior.<br/><br/>
          <strong style="color:#a78bfa;">What the GK paper actually says</strong><br/>
          GK's Capital Preservation Rule cuts spending 10% whenever the current withdrawal rate climbs more than 20% above the initial rate. This is the "safety brake" — markets crash, your portfolio drops, your withdrawal rate spikes, GK trims spending until the rate stabilizes.<br/><br/>
          The companion <em>Longevity Rule</em> says: skip the cut when 15 or fewer years remain. Jonathan Guyton's logic was reasonable — a 75-year-old shouldn't needlessly tighten the belt when actuarial life expectancy puts them close to the finish line. Better to spend it and enjoy the last years.<br/><br/>
          <strong style="color:#fbbf24;">Where it breaks: short retirements</strong><br/>
          When the <em>entire planning horizon</em> is 15 years (e.g. retire at 60, plan to 70), GK's longevity clause is active from day one. The safety brake never arms. If markets crash early, spending stays elevated, and the portfolio bleeds out. The paradoxical result: running a plan-to-70 scenario can show <em>lower</em> Monte Carlo success rates than the same setup with plan-to-87, even though the shorter retirement should be easier to fund.<br/><br/>
          We surfaced this empirically while testing the Plan-to-Age slider at 5.7% WR: plan-to-70 scored ~75% success while plan-to-87 scored ~92% — same money, same spending, only the horizon changed.<br/><br/>
          <strong style="color:#5eead4;">AiRA's fix — Smart Waterfall hybrid</strong><br/>
          The Smart Waterfall strategy (default in Profile → Withdrawal) splits at the 15-year threshold:<br/>
          • <strong>yearsRemaining &gt; 15</strong> → use Guyton-Klinger guardrails (adaptive, can cut spending in bad markets)<br/>
          • <strong>yearsRemaining ≤ 15</strong> → use Bengen 4% rule (inflation-only, no portfolio reaction)<br/><br/>
          The handoff happens exactly where GK's safety brake would otherwise be disabled. Long retirements still get GK's adaptive protection in the dangerous early years. Short retirements get steady real-dollar spending instead of GK's broken-safety-brake behavior.<br/><br/>
          <strong style="color:#94a3b8;">If you want pure GK</strong><br/>
          Pick "Guyton-Klinger (Dynamic)" in Profile → Withdrawal. That strategy is faithful to the 2006 paper — longevity clause and all. Useful if you're comparing AiRA's output to other planners that implement the original rule literally, or if you want to test the paradox yourself.<br/><br/>
          <strong style="color:#475569;">Is the paradox widely known?</strong><br/>
          The longevity clause is well-documented in the SWR research community (Pfau, Kitces, Big ERN, Bengen). The <em>short-horizon paradox that follows from it</em> is less discussed — most safe-withdrawal research assumes 25-30-year horizons, and FIRE/bridge-period planning rarely uses full GK simulation. We surfaced it independently by running edge cases on the Plan-to-Age slider. If you've seen it written up elsewhere, let us know — until then we'll treat it as an under-discussed corner of an otherwise well-studied rule.</p>`,
    source: "",
    verified: "",
     },
    {
    id:    "withdrawal-plan-two-questions",
    group: "Reading the Charts",
    icon:  "",
    title: "Withdrawal Plan — The Two Questions",
    keywords: ["withdrawal plan","which account first","how much to withdraw","sourcing","schedule"],
    body:  `<p class='help-lede'>The <strong>Withdrawal Plan</strong> tab is one tab with two collapsible sections.</p><p class='help-p'>They show the same underlying data through two different lenses — use them together, not as alternatives. The tax math is shared: both schedules use the same source-aware engine, so per-year fed/state tax agree.<br/><br/>
          <strong style="color:#5eead4;">Section 1 — “Where does each year's spending come from?”</strong><br/>
          Account-by-account sourcing. The engine walks the optimal order — cash → taxable brokerage → pre-tax (capped at your chosen bracket ceiling) → Roth last — and applies tax only where it's actually owed. Taxable-brokerage draws realize long-term capital gains on the growth portion (tracked with average-cost basis from your "Taxable cost basis %" profile setting), taxed at the 0/15/20% LTCG rates plus NIIT where applicable — not as ordinary income. Pre-tax draws stop at your bracket ceiling so you don't cross into a higher tier. Includes a Smart vs Naive (pretax-first) comparison showing how much tax the optimal ordering saves you, and flags landmines per year: SS torpedo, IRMAA triggered, RMDs active.<br/><br/>
          <strong style="color:#fbbf24;">Section 2 — “How does my chosen strategy pace spending year by year?”</strong><br/>
          Shows the trajectory of the <em>one</em> withdrawal strategy you've picked in Profile → Withdrawal. AiRA supports ten strategies (Guyton-Klinger, Fixed %, Vanguard Dynamic, VPW, CAPE, Kitces Ratcheting, Endowment, 1/N, 95% Rule, Risk-Based), but this view runs only the one selected. To compare two strategies, swap the selection in Profile and revisit this view — the schedule recomputes live.<br/><br/>
          <strong style="color:#94a3b8;">In short:</strong> Section 1 answers <em>where</em> the money comes from. Section 2 answers <em>how fast</em> you spend it. Both update live as you edit balances in Profile → Savings — there's no refresh button because there's no cache.<br/><br/>
          <strong style="color:#475569;">Note on capital gains:</strong> the engine tracks your taxable account's cost basis (set "Taxable cost basis %" in Profile — read it off your brokerage statement) and realizes gains on every taxable draw: 0/15/20% federal LTCG stacked on top of ordinary income, 3.8% NIIT above $250,000 MAGI (MFJ), gains taxed as ordinary income at the state level, and gains counted in IRMAA MAGI and Social Security provisional income. Growth after today increases the gain portion over time, exactly as it would in your real account. Remaining simplification: average-cost basis, not per-lot — no tax-loss-harvesting modeling.</p>`,
    source: "",
    verified: "",
     },
  // ── Tax Modeling ──────────────────────────────────────────
  {
    id:    "tax-treatment-matrix",
    group: "Tax Modeling",
    icon:  "",
    title: "Tax Treatment By Account Type",
    keywords: ["tax treatment","pre-tax","roth","taxable","account type","ira","401k"],
    body:  `<style>
.ttm-sub{font-size:var(--fs-small);color:#475569;margin-bottom:1.2rem}
.ttm-label{font-size:var(--fs-small);font-weight:700;color:var(--text-muted);margin:1.2rem 0 .5rem}
.ttm-acct-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:1.2rem}
.ttm-acct-card{background:#182038;border-radius:9px;border:.5px solid rgba(96,165,250,0.12);padding:10px 12px}
.ttm-acct-name{font-weight:700;font-size:12px;color:#e2e8f0;margin-bottom:4px}
.ttm-acct-detail{font-size:var(--fs-small);color:#94a3b8;line-height:1.55}
.ttm-scroll{overflow-x:auto;margin-bottom:1.2rem;border-radius:8px}
.ttm-matrix{width:100%;border-collapse:collapse;min-width:480px}
.ttm-matrix th{font-size:var(--fs-small);font-weight:400;color:#94a3b8;text-align:left;padding:6px 9px;border-bottom:1px solid rgba(96,165,250,0.12);white-space:nowrap}
.ttm-matrix td{font-size:var(--fs-small);padding:6px 9px;border-bottom:.5px solid rgba(96,165,250,0.08);vertical-align:middle;color:#e2e8f0}
.ttm-matrix tr:last-child td{border-bottom:none}
.ttm-matrix .ttm-rl{font-weight:400;color:#94a3b8;font-size:var(--fs-small)}
.ttm-matrix .ttm-col-tax{background:rgba(96,165,250,0.04)}
.ttm-note{font-size:var(--fs-small);color:#475569;margin-top:2px}
.ttm-pill{display:inline-block;padding:1px 7px;border-radius:7px;font-size:var(--fs-small);font-weight:400;white-space:nowrap;margin:1px 0}
.ttm-r0{background:#0f3d2a;color:#34d39a}
.ttm-rl2{background:#1a3a10;color:#7dca4a}
.ttm-rm{background:#3a2a0a;color:#f59e0b}
.ttm-rh{background:#3a1a0a;color:#f97316}
.ttm-rx{background:#3a0a0a;color:#f87171}
.ttm-rn{background:#1e2d4d;color:#475569}
.ttm-legend{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:.9rem}
.ttm-flag{background:rgba(239,159,39,0.08);border:1px solid rgba(239,159,39,0.35);border-radius:7px;padding:9px 13px;margin-bottom:8px;font-size:var(--fs-small);color:#e2e8f0;line-height:1.6}
.ttm-warn{background:rgba(226,75,74,0.08);border:1px solid rgba(226,75,74,0.35);border-radius:7px;padding:9px 13px;margin-bottom:8px;font-size:var(--fs-small);color:#e2e8f0;line-height:1.6}
</style>
<p class='help-lede'>How the IRS treats each dollar depending on where it lives — federal rules. State treatment varies; check your domicile.</p>

<p class="ttm-label">The four buckets</p>
<div class="ttm-acct-grid">
  <div class="ttm-acct-card">
    <div class="ttm-acct-name">Taxable brokerage</div>
    <div class="ttm-acct-detail">After-tax contributions. Dividends and interest taxed each year. Gains taxed at sale. Most flexible — but most tax-exposed bucket.</div>
  </div>
  <div class="ttm-acct-card">
    <div class="ttm-acct-name">Pre-tax 401k / IRA</div>
    <div class="ttm-acct-detail">Pre-tax contributions. Grows tax-deferred. Every dollar withdrawn is ordinary income — no capital gains treatment, ever.</div>
  </div>
  <div class="ttm-acct-card">
    <div class="ttm-acct-name">Roth IRA</div>
    <div class="ttm-acct-detail">After-tax contributions. Grows tax-free. Qualified withdrawals (age 59½ + 5-year rule) are 0% federal. No RMDs.</div>
  </div>
  <div class="ttm-acct-card">
    <div class="ttm-acct-name">HSA</div>
    <div class="ttm-acct-detail">Pre-tax contributions. Tax-free growth and withdrawal for qualified medical. After 65 non-medical use = ordinary income, like a 401k.</div>
  </div>
</div>

<p class="ttm-label">How income type maps to tax rate — by bucket</p>
<div class="ttm-legend">
  <span class="ttm-pill ttm-r0">0%</span>
  <span class="ttm-pill ttm-rl2">low &lt;10%</span>
  <span class="ttm-pill ttm-rm">mid 10–20%</span>
  <span class="ttm-pill ttm-rh">high 20–35%</span>
  <span class="ttm-pill ttm-rx">max 35%+</span>
  <span class="ttm-pill ttm-rn">N/A</span>
</div>
<div class="ttm-scroll">
<table class="ttm-matrix">
<thead><tr>
  <th style="width:22%">Income type</th>
  <th style="width:22%" class="ttm-col-tax">Taxable brokerage<br><span class="ttm-note">(federal · state varies)</span></th>
  <th style="width:20%">Pre-tax 401k / IRA<br><span class="ttm-note">at withdrawal</span></th>
  <th style="width:18%">Roth IRA<br><span class="ttm-note">qualified</span></th>
  <th style="width:18%">HSA<br><span class="ttm-note">qual. medical</span></th>
</tr></thead>
<tbody>
<tr>
  <td class="ttm-rl">Long-term cap gains<br><span class="ttm-note">assets held &gt;1 year</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-r0">0% fed</span> lower incomes<br>
    <span class="ttm-pill ttm-rm">15% fed</span> middle incomes<br>
    <span class="ttm-pill ttm-rh">20% fed</span> high incomes<br>
    <span class="ttm-pill ttm-rm">+NIIT 3.8%</span> high MAGI<br>
    <span class="ttm-note">State: some follow fed LTCG rates; others tax as ordinary income</span>
  </td>
  <td><span class="ttm-pill ttm-rh">ordinary income</span><br><span class="ttm-note">No LTCG treatment — ever. All withdrawals = wages equivalent.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span><br><span class="ttm-note">No tax event inside or at withdrawal.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span><br><span class="ttm-note">No tax event if qualified medical.</span></td>
</tr>
<tr>
  <td class="ttm-rl">Qualified dividends<br><span class="ttm-note">most US stocks, ETFs</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-r0">0% fed</span> lower incomes<br>
    <span class="ttm-pill ttm-rm">15% fed</span> middle incomes<br>
    <span class="ttm-note">Same thresholds as LTCG · state varies</span>
  </td>
  <td><span class="ttm-pill ttm-rh">ordinary income</span><br><span class="ttm-note">Reinvested inside — tax-deferred until withdrawal.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span><br><span class="ttm-note">Compounds tax-free.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
</tr>
<tr>
  <td class="ttm-rl">Ordinary dividends<br><span class="ttm-note">REITs, non-qualified</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-rh">ordinary income fed</span><br>
    <span class="ttm-note">No preferential rate · state tax on top</span>
  </td>
  <td><span class="ttm-pill ttm-rh">ordinary income</span><br><span class="ttm-note">Deferred — paid at withdrawal, not now.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
</tr>
<tr>
  <td class="ttm-rl">Interest income<br><span class="ttm-note">bonds, T-bills, CDs</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-rh">ordinary income fed</span><br>
    <span class="ttm-note">US Treasuries: state-exempt · state varies for other instruments</span>
  </td>
  <td><span class="ttm-pill ttm-rh">ordinary income</span><br><span class="ttm-note">Deferred until withdrawal.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
</tr>
<tr>
  <td class="ttm-rl">Short-term cap gains<br><span class="ttm-note">assets held ≤1 year</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-rx">ordinary income fed</span><br>
    <span class="ttm-note">No preferential rate. Worst tax outcome in this bucket.</span>
  </td>
  <td><span class="ttm-pill ttm-rh">ordinary income</span><br><span class="ttm-note">Deferred.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
</tr>
<tr>
  <td class="ttm-rl">Return of capital<br><span class="ttm-note">options-income funds</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-r0">0% now</span><br>
    <span class="ttm-note">Reduces cost basis. Taxed as LTCG or STCG at sale — deferred, not forgiven.</span>
  </td>
  <td><span class="ttm-pill ttm-rn">irrelevant</span><br><span class="ttm-note">Everything = ordinary income at withdrawal regardless.</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
  <td><span class="ttm-pill ttm-r0">0%</span></td>
</tr>
<tr>
  <td class="ttm-rl">Withdrawal / distribution<br><span class="ttm-note">spending in retirement</span></td>
  <td class="ttm-col-tax">
    <span class="ttm-pill ttm-r0">basis: 0%</span><br>
    <span class="ttm-pill ttm-rl2">gains: LTCG rate</span>
  </td>
  <td>
    <span class="ttm-pill ttm-rh">ordinary income</span><br>
    <span class="ttm-note">Stacks with SS, RMDs. State treatment varies widely.</span>
  </td>
  <td><span class="ttm-pill ttm-r0">0% federal</span><br><span class="ttm-note">Most states follow federal treatment.</span></td>
  <td>
    <span class="ttm-pill ttm-r0">0% if medical</span><br>
    <span class="ttm-pill ttm-rh">ordinary if non-medical</span>
  </td>
</tr>
</tbody>
</table>
</div>

<div class='help-note help-note--risk'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>The "taxable first" rule only applies if you have a taxable brokerage.</strong> If your portfolio is entirely pre-tax (traditional IRA/401k), Roth, and HSA, there are no long-term gains to harvest at preferential rates. Pre-tax withdrawals are always ordinary income — the account wrapper, not the underlying holding, determines the tax rate.</div></div>
<div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>State domicile changes the math significantly.</strong> States that tax capital gains as ordinary income eliminate the federal 0% LTCG advantage for taxable accounts. States with no income tax (such as FL, TX, or WA on most income) make taxable gains meaningfully cheaper. Your domicile decision before retirement is one of the highest-leverage tax moves available.</div></div>
<div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>The pre-tax trap.</strong> Large traditional IRA / 401k balances generate forced ordinary income at RMD age, stacking with Social Security taxation and IRMAA surcharges. A Roth conversion ladder in the years before RMDs begin is the primary tool for reducing this exposure.</div></div>
<div class='help-note'><span class='help-note-icon' aria-hidden='true'>!</span><div><strong>The optimal withdrawal order:</strong> Roth last (preserve tax-free compounding), HSA for medical (0% always), taxable next (LTCG rates), pre-tax bracketed to avoid crossing into a higher tier. This order minimizes lifetime taxes across all states.</div></div>`,
    source: "",
    verified: "",
  },
  {
    id:    "tax-drag",
    group: "Tax Modeling",
    icon:  "",
    title: "Tax Drag Adjustment",
    keywords: ["tax drag","taxable account","dividends","capital gains","after-tax return","adjustment"],
    body:  `<p class='help-lede'><strong>What is tax drag?</strong> Every dollar you withdraw from a pre-tax account is taxed as ordinary income before you can spend it.</p><p class='help-p'> "Tax drag" is the gross-up factor AiRA applies so the after-tax cash you keep matches your stated annual spending. If your spend target is $80,000 and your effective drag is 10%, the engine pulls $88,000 from the portfolio so $80,000 lands in your pocket.<br/><br/>
            <strong style="color:#e2e8f0;">Why it varies by year:</strong> Tax exposure isn't flat across retirement. The drag percentage rises in three stages:<br/>
            • <strong>Before Social Security claims</strong> — lowest drag. You're living off taxable / Roth draws with no SS income on the return.<br/>
            • <strong>SS started, before RMDs</strong> — moderate drag. SS becomes partially taxable; provisional-income math starts to bite.<br/>
            • <strong>RMD age and beyond</strong> — highest drag. Forced pre-tax withdrawals stack with SS taxation and IRMAA exposure.<br/><br/>
            <strong style="color:#e2e8f0;">Filing status matters:</strong> Single filers see higher drag than MFJ at every stage — halved brackets and a halved standard deduction mean the same dollar of income hits a higher marginal rate sooner.<br/><br/>
            <strong style="color:#e2e8f0;">Toggle ON (default):</strong> Realistic mode. Withdrawals are grossed up so the spend number you entered is the after-tax amount you actually get to use. This is what you should leave on for any plan you intend to act on.<br/><br/>
            <strong style="color:#e2e8f0;">Toggle OFF:</strong> Pre-tax view. Useful for sanity-checking the underlying portfolio dynamics without tax noise, but it overstates how long your money lasts because Uncle Sam still takes his cut in real life.<br/><br/>
            <strong style="color:#e2e8f0;">Note:</strong> This is the engine's <em>simplified</em> drag model for the high-level success-rate view. The detailed year-by-year withdrawal schedule (and the Roth conversion explorer) compute exact federal + state + IRMAA tax using full progressive brackets — not the drag approximation.</p>`,
    source: "",
    verified: "",
  },
     {
    id:    "tax-room",
    group: "Roth Conversions",
    icon:  "",
    title: "Using Tax Room",
    keywords: ["tax room","roth conversion","tax bracket","bracket fill","conversion","irmaa","fafsa","income limit"],
    body:  `<p class='help-lede'>Tax Room is the amount of taxable income you can add in a given year without pushing yourself into a higher tax bracket.</p><p class='help-p'>
    AiRA's Roth conversion tool uses this concept to optimize how much of your traditional assets to convert each year,
    aiming to fill up your current tax bracket without spilling into the next one.
    By strategically using your Tax Room, you can minimize the total taxes paid over time
    and maximize the amount growing tax-free in your Roth account.
    It's like packing a suitcase for a trip—you want to fill it up as much as possible without going over the weight limit.
     AiRA helps you find that sweet spot for your retirement tax strategy. And remember, the goal isn't just to
      convert as much as possible—it's to convert smartly,
      using your Tax Room to your advantage while keeping an eye on the overall tax picture. Once you understand how to
      use Tax Room effectively, you can make informed decisions about your Roth conversions and optimize your retirement income strategy. Save
      the amount and it will automatically be factored in the Roth Conversion forecast for the year you selected. This allows Aira to
      create a better RMD and Roth conversion schedule for the years after, since it knows how much of your tax bracket you used in the year you made the conversion.</p><h3 class='help-sub'>Setting Limits</h3><p class='help-p'>The suggested amount fills your target bracket, then stops at the first limit you set:</p><ul><li><strong>Max Tax To Pay</strong>: the most tax you want this conversion to cost. It starts at your cash balance.</li><li><strong>Stop At Income (AGI)</strong>: keeps your adjusted gross income, conversion included, at or under a number, such as $100,000. Leave it at 0 for no limit.</li><li><strong>IRMAA</strong>: with IRMAA-Safe or the Medicare guard on, from age 63 the conversion also stops at the first IRMAA line.</li></ul><p class='help-p'>Each limit is checked with the conversion included. A conversion can make more of your Social Security taxable, so AiRA counts that too. The line under the result shows the income and tax you end up with, and which limit stopped it.</p><h3 class='help-sub'>FAFSA</h3><p class='help-p'>FAFSA uses income from two years before the school year: 2026 income counts for 2028-29. Tick <strong>Child In College</strong> and enter your family size and countable savings, and AiRA estimates how much the conversion raises your Student Aid Index (SAI), using the federal formula. A higher SAI means less need-based aid. Schools that use the CSS Profile have their own formula, so treat the number as a guide for those.</p><p class='help-p'>Saving the amount to the Lifetime Ladder saves the dollar figure, not the limits. The plan won't re-check them later.</p>`,
    source: "src/App.jsx This Year panel; FAFSA: 2027-28 SAI and Pell Grant Eligibility Guide (U.S. Department of Education, June 2026), Formula A",
    verified: "2026-11-30",
     },

  // ── 3-Bucket Strategy ────────────────────────────────────
  {
    id:    "bucket-overview",
    group: "3-Bucket Strategy",
    icon:  "",
    title: "What Are The 3 Buckets?",
    keywords: ["buckets","3 bucket","cash bucket","bucket strategy","sequence of returns","safe money"],
    body:  `<p class='help-lede'>The 3-bucket strategy organizes your retirement assets by <em>when</em> you need them, not just what they are. Each bucket has a specific job and a rule about when it can be touched.</p><p class='help-p'><br/><br/>
<strong style="color:#0ea5e9;">Bucket 1 — Cash (0–3 years)</strong><br/>
Your checking account for retirement. This is the money that pays your bills right now — HYSA, money market, SGOV, short-term T-bills. It should hold 3 years of spending so a market crash never forces you to sell stocks at the worst moment. Target return: 2–4%. <em>Never invest this bucket in anything that can lose value.</em><br/><br/>
<strong style="color:#a78bfa;">Bucket 2 — Income &amp; Stability (3–10 years)</strong><br/>
The bridge bucket. Bonds, balanced funds, dividend-paying stocks, REITs — conservative investments that can be liquidated safely when markets are down. When Bucket 1 runs low, you sell from here to refill it. Hold 5–10 years of spending here so you're never forced to touch Bucket 3 during a downturn. Target return: 3–5%. In AiRA, your taxable brokerage and pre-tax IRA default to Bucket 2.<br/><br/>
<strong style="color:#10b981;">Bucket 3 — Long-Term Growth (10+ years)</strong><br/>
The engine room. Stocks, ETFs, growth funds, international equity — assets that can drop 40% and you don't care, because you don't need this money for a decade or more. Target return: 6–8%. This is where your Roth IRA lives. Let it compound. In AiRA, Roth and HSA accounts default to Bucket 3.<br/><br/>
<strong style="color:#e2e8f0;">Why it works:</strong> Sequence-of-returns risk — a crash in your first few years of retirement — is the biggest threat to a retirement plan. Buckets address it by ensuring you always have 1–2 years of cash on hand. You never sell stocks when they're down 40%. You wait, draw from cash, and refill when the market recovers.<br/><br/>
<strong style="color:#fbbf24;">What AiRA simulates, and what it leaves to you:</strong> Turning on <strong>Bucket investing</strong> (Withdrawal Plan → Account draw order) makes the simulation invest each bucket according to its tag — B1 grows at your cash rate, safe from a crash — and pass Bucket 2's yield across to Bucket 1 each year until Bucket 1 hits its target. The <em>refill protocol</em> — selling Bucket 3 to top up Bucket 1 after a good year, and holding off after a bad one — is guidance the Buckets tab gives you to act on, not something the simulation performs. Your draw order is unchanged by the setting.<br/><br/>
<strong style="color:#e2e8f0;">An honest note on the numbers:</strong> Research by Michael Kitces (2014) found that a bucket strategy which avoids selling low but never <em>buys</em> low performs about the same as simply rebalancing a total-return portfolio every year — the discipline captures half the benefit, not both halves. Expect buckets to make a crash easier to live through rather than to produce a materially higher success rate. That behavioral value is real, and it is the honest reason to use them.</p>`,
    source: "",
    verified: "",
  },
  {
    id:    "bucket-setup",
    group: "3-Bucket Strategy",
    icon:  "",
    title: "Setting Up Your Buckets",
    keywords: ["bucket setup","refill","bucket targets","cash reserve","years of spending","allocation"],
    body:  `<p class='help-lede'>AiRA assigns each account to a bucket automatically based on account type, but you can override any assignment.</p><p class='help-p'><br/><br/>
<strong style="color:#e2e8f0;">Default assignments:</strong><br/>
• <strong style="color:#94a3b8;">Cash / Savings</strong> → Bucket 1 (your spending runway)<br/>
• <strong style="color:#fbbf24;">Taxable Brokerage</strong> → Bucket 2 (sell here first when B1 runs low)<br/>
• <strong style="color:#0ea5e9;">Pre-Tax IRA / 401(k)</strong> → Bucket 2 (bracket-limited draws)<br/>
• <strong style="color:#a78bfa;">Roth IRA</strong> → Bucket 3 (last resort, let it grow)<br/>
• <strong style="color:#34d399;">HSA</strong> → Bucket 3 (tax-free for medical, treat as growth)<br/><br/>
<strong style="color:#e2e8f0;">To override:</strong> Go to <strong>Profile → Savings</strong>. Each account row has <strong>[B1] [B2] [B3]</strong> buttons. Click the button for the bucket you want that account assigned to. The button highlights when active.<br/><br/>
<strong style="color:#e2e8f0;">Common override scenarios:</strong><br/>
• You hold bonds <em>inside</em> your Roth → reassign that Roth account to B2<br/>
• You have a Solo 401(k) you want to keep as long-term growth → reassign to B3<br/>
• You have a money market inside a taxable account → reassign to B1<br/><br/>
Once your accounts are assigned, the <strong>Buckets tab</strong> automatically shows your live balances, progress toward floor/target for each bucket, and a monthly directive telling you exactly what to do.</p>`,
    source: "",
    verified: "",
  },
  {
    id:    "bucket-directive",
    group: "3-Bucket Strategy",
    icon:  "",
    title: "Reading The Monthly Directive",
    keywords: ["monthly directive","rebalance","refill buckets","action","bucket directive","withdrawal"],
    body:  `<p class='help-lede'>The <strong>Monthly Directive</strong> at the top of the Buckets tab is the operational heart of the bucket system.</p><p class='help-p'> It checks your actual account balances against your floor and target thresholds and gives you a specific instruction.<br/><br/>
<strong style="color:#34d399;">All buckets healthy — no action needed</strong><br/>
Everything is within range. The directive shows how many months until Bucket 1 approaches its floor so you know when to check back.<br/><br/>
<strong style="color:#fbbf24;">Bucket 1 below target — consider topping up</strong><br/>
You're above the floor (safe) but below the 2-year target. No urgency, but the directive shows you which account to pull from and how much if you want to restore the buffer now.<br/><br/>
<strong style="color:#f87171;">Bucket 1 below floor — replenish now</strong><br/>
Act on this. The directive shows step-by-step which account to sell from, how much, and the estimated tax on each move — in order of lowest-tax-first:<br/>
&nbsp;&nbsp;<strong>Step 1</strong> — Sell from your taxable brokerage (0% LTCG if you're in a low bracket)<br/>
&nbsp;&nbsp;<strong>Step 2</strong> — Withdraw from your pre-tax IRA / 401(k), limited to stay within your current bracket<br/>
&nbsp;&nbsp;<strong>Step 3</strong> — Roth only as an emergency (never touch this if B2 has anything left)<br/><br/>
<strong style="color:#e2e8f0;">Floor and target thresholds (adjustable in the Buckets tab):</strong><br/>
• B1 Floor = 1 year of planned spending (replenishment trigger)<br/>
• B1 Target = your chosen years × annual spend (default 3 years)<br/>
• B2 Floor = 5 years of spending (default)<br/>
• B2 Target = max(your chosen years, SS-gap years) × annual spend<br/><br/>
<strong style="color:#e2e8f0;">AiRA uses threshold-based replenishment, not sequential depletion.</strong> Some bucket calculators deplete B1 completely before touching B2. AiRA instead refills B1 from B2 before it runs dry — this is more tax-optimal because it lets you control the timing and tax bracket of each draw.<br/><br/>
<strong style="color:#e2e8f0;">Tax guidance is live:</strong> The tax estimate in each step comes from AiRA's waterfall simulation — it uses your actual projected income in the first year of retirement to determine your marginal bracket and whether you're in the 0% LTCG zone.</p>`,
    source: "",
    verified: "",
  },

  // ── AI Action Plan ────────────────────────────────────────
  {
    id:    "ai-analysis",
    group: "AI Action Plan",
    icon:  "",
    title: "AI Analysis — What The Badges Mean",
    keywords: ["ai analysis","badges","action plan","ai","confidence","review"],
    body:  `<p class='help-lede'>After you click <strong>Run AI</strong> on the Action Plan tab, AiRA sends your profile and Monte Carlo results to Gemini and asks it to review every card on your plan.</p><p class='help-p'>Two indicators appear on each card once that review is complete:<br/><br/>
<strong style="color:#818cf8;">AI insight</strong> — Gemini found something specific and quantitative to add for this card. The insight appears directly on the card face and in full detail when you open the card. Examples: the exact dollar amount you'd save by claiming SS at 70 vs 62 given your balance, the specific IRMAA threshold your projected MAGI is approaching, or the Roth conversion amount that fills your 12% bracket this year.<br/><br/>
<strong style="color:#64748b;">AI reviewed</strong> — Gemini reviewed this card and agreed it is already comprehensive — there was nothing specific to add beyond what the rules engine already flagged. This confirms the card was not skipped.<br/><br/>
Cards with no badge have not yet been reviewed by AI. Run AI again at any time to refresh — insights update based on your current profile and latest Monte Carlo run.<br/><br/>
<strong style="color:#e2e8f0;">Note:</strong> AI analysis uses AiRA credits (powered by Google Gemini). Each run costs approximately 5 credits. Credits are deducted only after a successful response.</p>`,
    source: "",
    verified: "",
  },
  {
    id:    "own-ai-key",
    group: "AI Action Plan",
    icon:  "",
    title: "Use Your Own AI Key",
    keywords: ["api key", "own key", "gemini", "openrouter", "deepseek", "ai cost", "privacy"],
    body:  "<p class='help-lede'>You can run AiRA's AI features with your own key from Google Gemini, OpenRouter or DeepSeek instead of buying AiRA credits. The planner itself needs no key.</p><h3 class='help-sub'>Two Ways To Pay For AI</h3><p class='help-p'><strong>AiRA credits:</strong> nothing to set up. You buy a pack and AiRA handles the AI.<br/><strong>Your own key:</strong> you open an account with one of the three companies and pay them directly. AiRA adds no charge.</p><p class='help-p'>If you have bought something from AiRA in this browser, most AI features use your AiRA credits, even when a key is saved.</p><h3 class='help-sub'>Add Your Key</h3><p class='help-p'>1. Create a key on the company's website: <a href='https://aistudio.google.com/app/apikey' target='_blank' rel='noopener'>Google Gemini</a>, <a href='https://openrouter.ai/keys' target='_blank' rel='noopener'>OpenRouter</a> or <a href='https://platform.deepseek.com/api_keys' target='_blank' rel='noopener'>DeepSeek</a>.<br/>2. In AiRA, open Plan Inputs, Settings, AI Assistant.<br/>3. Paste it into Your AI Key. AiRA can tell which company it belongs to.<br/>4. Keep the recommended model or pick another.</p><p class='help-p'>AiRA holds one key at a time. Live Updates uses Google Search, so it needs a Gemini key or AiRA credits.</p><h3 class='help-sub'>What It Costs</h3><p class='help-p'>The company sets the price, and it depends on the model you pick. Check its price page first, and set a spending limit there if it offers one. AiRA can't see or refund what they charge you.</p><h3 class='help-sub'>Your Key And Your Privacy</h3><p class='help-p'>Your key is saved in this browser, not on AiRA's servers. AiRA sends it only to the company it belongs to. Don't save a key on a shared computer. To remove it, clear the box.</p><p class='help-p'><strong>Exported plan files include your key</strong>, so you don't have to type it again when you import the file in another browser. Anyone who has the file can read the key and spend your money with it. Keeping the file safe is up to you. Before you share a plan, clear the key and export again. If a file with your key gets out, delete that key on the company's website and create a new one.</p><p class='help-p'>If a browser already has a key, importing a file doesn't replace it.</p><p class='help-p'>When you use an AI feature, that company receives your question and the plan figures the feature needs, such as ages, balances, spending and state. It handles them under its own privacy policy. OpenRouter also passes them on to the companies that run its models.</p><h3 class='help-sub'>Check What The AI Says</h3><p class='help-p'>AI can misread a question or get a figure wrong. Its answers are for education, not financial, tax or legal advice.</p>",
    source: "src/ai/providers.js, src/ai/ai-analysis.js callViaProxy",
    verified: "2026-12-26",
  },
  {
    id:    "live-search",
    group: "AI Action Plan",
    icon:  "",
    title: "Live Search — Real-Time Market & Tax Data",
    keywords: ["live search","real-time","market data","tax data","search","current rates"],
    body:  `<p class='help-lede'>The <strong style="color:#22d3ee;">Live Updates</strong> button on the Action Plan tab triggers a separate AI call that uses <strong>Google Search grounding</strong> — Gemini searches the web in real time before generating cards.</p><p class='help-p'>This is different from the standard AI analysis, which works entirely from your profile data.<br/><br/>
<strong style="color:#e2e8f0;">What it searches for:</strong><br/>
• Current IRS contribution limits (401k, IRA, HSA) and catch-up amounts<br/>
• Federal tax bracket and standard deduction updates for the current year<br/>
• Long-term capital gains thresholds and NIIT changes<br/>
• Social Security COLA announcements and trust fund solvency news<br/>
• Medicare Part B premiums and IRMAA surcharge thresholds<br/>
• Safe withdrawal rate research updates<br/>
• Current 10-year Treasury yield and I-Bond rates<br/>
• State-specific retirement income tax rules (based on your domicile)<br/>
• SECURE 2.0 provisions taking effect this year<br/><br/>
<strong style="color:#e2e8f0;">How to read Live cards:</strong> Each card carries a <strong style="color:#22d3ee;">LIVE</strong> badge and a source field showing which website or publication the data came from. Only cards with specific current numbers are created — if a search returns only general knowledge, no card is generated for that topic.<br/><br/>
<strong style="color:#e2e8f0;">When to use it:</strong> Run Live Updates at the start of each year (after IRS announcements in November/December) or any time you suspect a tax law or benefit change may affect your plan. The standard AI analysis does not search the web — these two features complement each other.</p>`,
    source: "",
    verified: "",
  },
  {
    id:    "stress-test",
    group: "Risk & Returns",
    icon:  "",
    title: "Stress Test: Does Your Plan Survive a Bad Break?",
    keywords: ["stress", "crash", "long-term care", "live to 100", "spouse", "sequence", "2000", "recession"],
    body:  "<p class='help-lede'>The Stress test tab re-runs your plan with one thing gone wrong, so you can see how much a bad break costs.</p><h3 class='help-sub'>What You See</h3><p class='help-p'>Each card shows two numbers. The big one is how many percentage points the share of funded plans falls versus your baseline. <strong>Drops to</strong> is the share still funded.</p><ul><li><strong>Market Crashes Early:</strong> a one-year equity shock right at retirement. Pick -10%, -25% or -40%, or edit the crash using real history or your own years.</li><li><strong>Long-Term Care Event:</strong> 3 years of memory care at about $110,000 a year.</li><li><strong>Live to 100:</strong> 15 extra years of withdrawals.</li><li><strong>Spouse Passes Early:</strong> your spouse dies on day one. You keep the larger Social Security check and the Survivor Keeps share of their pensions, and file Single. It does not test your own death; to do that, set Model the first death in Profile.</li></ul><h3 class='help-sub'>Quick Check or Precise Run</h3><p class='help-p'><strong>Quick check</strong> gives every card a fast estimate. <strong>Precise run</strong> gives one card the full 3,000-path result.</p><h3 class='help-sub'>What It Does Not Change</h3><p class='help-p'>The simulation varies market returns, inflation, rental reliability and healthcare shocks. Your spending, claim ages, retirement age and any modelled death are held at what you entered. So this measures how much market risk the plan absorbs, not the overall odds that your retirement works out.</p><h3 class='help-sub'>The 2000–2012 Replay</h3><p class='help-p'>Below the cards, a chart replays your plan with the actual 2000–2012 S&amp;P 500 sequence at the start of retirement. The <strong>Stress test 2000–12</strong> figure in the headline strip is the share of paths still funded under it. Open <strong>Show year-by-year S&amp;P sequence</strong> to see each year.</p>",
    source: "Analysis → Stress test tab (checked against the live app)",
    verified: "2026-11-08",
  },
  {
    id:    "irmaa",
    group: "Tax Modeling",
    icon:  "",
    title: "IRMAA: The Medicare Surcharge",
    keywords: ["irmaa", "medicare", "part b", "surcharge", "lookback", "irmaa-safe", "magi", "guard"],
    body:  "<p class='help-lede'>IRMAA is an extra charge on Medicare premiums for higher-income retirees. AiRA adds it to your plan's costs when your income crosses a tier.</p><h3 class='help-sub'>The Tiers</h3><p class='help-p'>AiRA uses the CMS figures for a two-person Medicare household: the 2026 table for 2026 and the published 2027 table from 2027 on, grown by your inflation setting after that. The surcharge covers Part B and Part D together, because prescription drugs are a large share of retiree health spending. For 2027, income above each line moves you to that tier's yearly surcharge (2026 in brackets):</p><ul><li>Above $224,000 ($218,000): $2,378.40 a year ($2,296.80)</li><li>Above $282,000 ($274,000): $5,978.40 a year ($5,769.60)</li><li>Above $354,000 ($342,000): $9,576 a year ($9,240)</li><li>Above $424,000 ($410,000): $13,173.60 a year ($12,710.40)</li><li>Above $750,000 (same): $14,371.20 a year ($13,872)</li></ul><p class='help-p'>For a single filer the lines are half as high, except the top one at $500,000.</p><h3 class='help-sub'>The Two-Year Lookback</h3><p class='help-p'>Medicare sets the charge from your income two years earlier, and AiRA does the same in the withdrawal plan. A large Roth conversion or one-off income therefore raises the charge two years later, not in the year it happens.</p><h3 class='help-sub'>Staying Under a Tier</h3><p class='help-p'>Two settings keep your income under the first IRMAA line from age 63, because income at 63 sets the surcharge at 65:</p><ul><li><strong>IRMAA-Safe</strong>: a choice on <strong>Analysis</strong> → <strong>Roth conversions</strong> and in <strong>Stop pre-tax draws at</strong>. Conversions and pre-tax withdrawals stop at the first line.</li><li><strong>Avoid Medicare (IRMAA) surcharges</strong>: a checkbox that adds the same stop to any bracket you pick, such as 22% or 24%. Whichever limit is lower wins.</li></ul><h3 class='help-sub'>Which Income Counts</h3><p class='help-p'>The IRMAA line is measured in MAGI (modified adjusted gross income): your income before the standard deduction, including capital gains and the taxable part of Social Security. That makes it lower than it looks next to a tax bracket. For a couple, $218,000 of MAGI is only about $186,000 of taxable income.</p><h3 class='help-sub'>Social Security Can Push You Over</h3><p class='help-p'>A Roth conversion can make more of your Social Security taxable, up to 85 cents for each dollar converted. So a conversion sized to fit under the line can still cross it once that extra Social Security is added. AiRA checks your income again with the conversion included and trims the conversion until it fits.</p>",
    source: "src/data/irmaa2026.js, src/data/irmaa2027.js (CMS Medicare Parts A & B fact sheets, 14 Nov 2025 and 17 Nov 2026); IRMAA cap: src/engine/maxConversionUnderCap.js",
    verified: "2026-11-24",
  },
  {
    id:    "pricing",
    group: "Getting Started",
    icon:  "",
    title: "Pricing: What Is Free and What Is Paid",
    keywords: ["pricing", "price", "paid", "free", "credits", "college pass", "report", "buy"],
    body:  "<p class='help-lede'>The planner is free. You pay only for AI analysis, the printable report, and the College Pass. Features marked with a <strong>Paid</strong> badge are part of a paid option.</p><h3 class='help-sub'>Free</h3><p class='help-p'>Every plan input, the Monte Carlo forecast, Net Worth, Analysis (Roth conversions, Tax Room, withdrawal plan, stress test, buckets) and Action Plan. Your plan stays in this browser.</p><h3 class='help-sub'>AI Analysis: Credits</h3><p class='help-p'>AI analysis is paid with prepaid credits, because each answer costs us AI usage. Packs are $5 for 5,000 credits, $10 for 10,000 and $15 for 15,000.</p><p class='help-p'>You can also use your own key from Google Gemini, OpenRouter or DeepSeek and pay that company directly. See Use Your Own AI Key.</p><h3 class='help-sub'>Printable Report</h3><p class='help-p'>Buy it once for $9 and keep it. It is a separate purchase: credits do not open it, and it does not expire. It includes How Do You Compare?, which sets your net worth, retirement accounts and share in stocks beside couples or singles your age, using the Federal Reserve's 2025 Survey of Consumer Finances.</p><h3 class='help-sub'>College Pass: $29 for 12 Months</h3><p class='help-p'>The College Planner shows which tax years count for FAFSA, how much a Roth conversion in each of those years raises your Student Aid Index, the aid you would lose, and the total cost per converted dollar, tax included. The pass is good for 12 months from the day you buy it. It is a one-time payment, not a subscription: buy it again if you need another year. A refunded pass ends when the refund is made. The figures are estimates from the federal Student Aid Index formula, not financial or aid advice.</p><p class='help-p'><a href='/pricing' target='_blank' rel='noopener'>What each paid part does, in one page</a></p>",
    source: "src/billing/credits.js CREDIT_PACKS, REPORT_PRICE_USD; src/compare/; owner decisions 2026-12-25 (report is $9 only), 2026-11-30 ($29) and 2026-12-02 (12 months from purchase, refund ends the pass)",
    verified: "2026-12-25",
  },
  {
    id:    "college-how-it-works",
    group: "Tax Modeling",
    icon:  "",
    title: "How The College Planner Works",
    keywords: ["college", "college planner", "roth conversion", "fafsa", "aid", "break-even"],
    body:  "<p class='help-lede'>The College Planner answers one question: should you convert to Roth this year, given that this year's income sets your child's aid two years from now?</p>" +
      "<ol><li>Add each child and the school's yearly cost of attendance. AiRA lists every tax year whose income FAFSA reads (two years before each aid year).</li>" +
      "<li>Choose Details on a year to check its income and see how it becomes the SAI. AiRA uses what you type here first, then Tax Room, then Current Wages from Plan inputs until you retire. A year with no income gets no suggestion.</li>" +
      "<li>For each year, AiRA suggests the Roth conversion that saves the most. Converting now costs the tax plus the aid you lose, because a higher income raises your Student Aid Index (SAI). Converting later costs your later tax rate. Once your SAI is above the cost of attendance there is no aid left to lose, so only tax counts.</li></ol>" +
      "<h3 class='help-sub'>Why It Differs From The Conversion Plan</h3><p class='help-p'>The Conversion Plan tab fills a tax bracket every year from retirement on and does not count college aid. The College Planner looks only at the years FAFSA reads. The two numbers are for different years and different goals, so they will not match.</p>" +
      "<h3 class='help-sub'>The Later Tax Rate Is Your Guess</h3><p class='help-p'>The saving depends on the tax rate you expect to pay on this money later. The break-even rate shows how low that guess can go before converting now stops paying off.</p>" +
      "<p class='help-p'>These are estimates from the federal FAFSA formula, not tax or financial advice. CSS Profile schools count income their own way. A Roth conversion cannot be undone.</p>",
    source: "src/forecast/collegeAid.js (bestConversion, yearOutcome); src/forecast/fafsaSai.js",
    verified: "2026-12-05",
  },
  {
    id:    "student-aid-index",
    group: "Tax Modeling",
    icon:  "",
    title: "How The Student Aid Index Works",
    keywords: ["sai", "student aid index", "fafsa", "css profile", "financial aid", "college"],
    body:  "<p class='help-lede'>The Student Aid Index (SAI) is the number FAFSA uses for what your family can pay toward one year of college. A higher SAI means less need-based aid. AiRA shows how much a Roth conversion raises it.</p>" +
      "<h3 class='help-sub'>SAI Is Not Aid</h3><p class='help-p'>Schools work out your need as <strong>cost of attendance minus SAI</strong>. Need-based aid can't be more than that need. So when a conversion raises your SAI by $7,000, your need drops by $7,000, and a school that meets full need gives you up to $7,000 less that year. If your SAI is already above the school's cost, you have no need either way, and a conversion costs you no aid. Merit scholarships don't depend on SAI.</p>" +
      "<h3 class='help-sub'>Which Year's Income Counts</h3><p class='help-p'>FAFSA uses your tax return from two years before the school year. 2025 income counts for 2027-28, 2026 for 2028-29, and so on. Income from the year after your child's last FAFSA year no longer counts, which is why AiRA's College tab shows when your income stops counting.</p>" +
      "<h3 class='help-sub'>How The Parents' Part Is Figured</h3><ul>" +
      "<li><strong>Income:</strong> adjusted gross income plus some untaxed income. A Roth conversion adds to it.</li>" +
      "<li><strong>Minus allowances:</strong> federal income tax you paid, Social Security and Medicare tax on wages, an employment expense allowance (35% of the parents' earned income, up to $5,200), and an income protection allowance for living costs ($46,590 for a family of four in 2027-28).</li>" +
      "<li><strong>Plus assets:</strong> 12% of your cash, savings and taxable investments, plus part of any business net worth. Retirement accounts and your home are not counted.</li>" +
      "<li><strong>Assessment:</strong> what is left is counted at 22% to 47%, rising with the amount. The SAI can go as low as -$1,500.</li></ul>" +
      "<p class='help-p'>Because the tax you pay is subtracted, part of a conversion's tax comes back as a lower SAI. Near the top rate, each converted dollar raises the SAI by about 40 cents.</p>" +
      "<h3 class='help-sub'>Two Children In College</h3><p class='help-p'>The current FAFSA no longer splits the parents' share between children who are in college at the same time. Each child's aid uses the full parent contribution.</p>" +
      "<h3 class='help-sub'>CSS Profile Schools</h3><p class='help-p'>Many private colleges also ask for the CSS Profile, run by the College Board. Each school applies its own version of the College Board's formula for its own aid. Many count home equity, and some divide the parents' share when siblings are in college. AiRA does not estimate the CSS Profile, so treat its numbers as federal aid only and check each school's net price calculator.</p>" +
      "<h3 class='help-sub'>The Student's Part</h3><p class='help-p'>Half of the student's income above their allowances ($12,220 plus their taxes) and 20% of their savings are added.</p>" +
      "<h3 class='help-sub'>When Assets Are Not Counted</h3><p class='help-p'>FAFSA skips asset questions if the family received a listed federal benefit, or parents' income is under $60,000 with a simple return. A family business with 100 or fewer full-time employees is also left out.</p>" +
      "<h3 class='help-sub'>What AiRA Leaves Out</h3><p class='help-p'>Parents who file no tax return, and state and school aid rules. AiRA uses the 2027-28 federal tables for every year until newer ones are published.</p>",
    source: "U.S. Department of Education, 2027-28 Student Aid Index (SAI) and Pell Grant Eligibility Guide, Formula A (src/forecast/fafsaSai.js); CSS Profile section is general, not a College Board source",
    verified: "2026-11-30",
  },
]