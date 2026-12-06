[View on GitHub](https://github.com/axwack/Aira_Monte_Carlo)

# AiRA Financial Freedom - Retirement Forecaster and Planner

**AI Retirement Assessment — Dedicated to Aera**

AiRA Forecaster is a comprehensive, client‑side web application for retirement planning. It uses historical market data, Monte Carlo simulations, and a variety of dynamic withdrawal strategies to help users explore how different savings and spending decisions might impact their financial future. I wrote this because I could not find a tool that was cost effective for what I needed. I also found some of the vendor solutions a little too cumbersome and didn't answer questions I needed. The real problem was I didn't speak their language. So rather than fight it, using AI, I developed this app to help me with the process. It has been an incredible journey to the point where now I know that this will be my main hustle in pre-and post retirement. I also YT about this topic where the end state will be a life in SE Asia vlogging about it and making this software better for you. If it helps you then I accomplished my mission.

## ✨ Why I Built This

This tool was created to address the limitations of generic retirement calculators. I wanted a system that:
- **Respects individual circumstances** (account types, tax domicile, real estate).
- **Models real‑world complexity** (pre‑tax vs. Roth, RMDs, sequence‑of‑returns risk).
- **Provides actionable insights** (dynamic action plans, strategy comparisons).
- **Puts privacy first** – everything runs in your browser; no data is sent to any server unless you explicitly choose to import/export a profile.
- **Made for Me but now for YOU** - I love the retirement planning arc. It's because it's personal and because of this journey, I have learned a lot about how to retire, what it means to retire and how to plan. What was started as anxiety quickly became a very systematic plan to help me enjoy life after work. 

## 🚀 Key Features

- **Multi‑bucket Monte Carlo simulation** – Tracks separate pre‑tax, Roth, taxable, HSA, and cash accounts.
- **Ten withdrawal strategies** – From Guyton‑Klinger to VPW, CAPE‑based, Endowment, 1/N, 95% Rule, and more.
- **Roth conversion explorer** – Models lifetime tax impact with bracket‑filling logic and IRMAA guardrails.
- **Real‑time deterministic projections** – See how any strategy behaves with median historical returns.
- **Dynamic action plan** – Generates a prioritized, colour‑coded list of to‑dos based on your Monte Carlo results.
- **Mortgage payoff visualisation** – Compare standard vs. accelerated payment schedules.
- **Net worth projection** – Charts liquid assets, mortgage debt, real estate and net worth.
- **Profile import/export** – Save your plan locally and share it across devices.
- **100% client‑side** – Your data never leaves your machine (except for optional feedback submissions).

## 🛠️ Technologies Used

- React 19
- Recharts
- Vite / Create React App
- Custom Monte Carlo engine with 99 years of S&P 500 & 50 years of bond data

## 📖 Getting Started

### Prerequisites
- Node.js (v18 or later)
- npm or yarn

### Installation

```bash
git clone https://github.com/axwack/Aira_Monte_Carlo.git
cd Aira_Monte_Carlo
npm install
npm start      # http://localhost:3000
```

Nothing is uploaded anywhere: the app runs entirely in your browser, and your plan is stored in local storage on your own machine.

To check the engine yourself, `npm test` runs the full suite (1,639 tests).

## 📄 License

AiRA is licensed under the **GNU Affero General Public License, version 3 or later**. The full text is in [LICENSE](./LICENSE).

**Running it yourself is unconstrained.** You can run, copy, modify and fork it for your own use, including privately, and you never have to publish anything. If you want to adapt it for your own retirement planning and keep your numbers on your own machine, the licence already allows that and asks nothing of you.

**If you distribute it, or host it for other people.** The AGPL asks two things: keep the copyright notices, and if you run a *modified* version as a network service, offer its source to the people using it. An unmodified copy served as-is needs nothing extra. That is the whole difference from MIT — it is the clause that stops a company taking this, closing it, and selling it back to you.

**If you cannot meet those terms.** A commercial licence is available for companies that cannot or will not publish their changes. See [COMMERCIAL.md](./COMMERCIAL.md).

**Contributing.** See [CONTRIBUTING.md](./CONTRIBUTING.md). Contributions need the CLA, because the project offers two licences and can only do that if it holds the rights to every line.

### DISCLAIMER

AiRA Forecaster is a financial modelling and educational tool. It does not constitute professional financial, investment, tax, or legal advice. All simulations are based on historical data and mathematical projections. Past performance is not indicative of future results. Use at your own risk and consult a qualified financial advisor, CPA, or tax professional before making any financial decisions.
