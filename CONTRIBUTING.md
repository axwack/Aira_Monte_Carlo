# Contributing

Thanks for looking. A few things worth knowing before you open a pull request.

## Run it first

```bash
npm install
npm start      # http://localhost:3000
npm test       # the full suite — 1,639 tests, all green before you start
```

If a test fails before you change anything, say so in the issue rather than working around it.

## What is welcome

- Bug reports with the screen, the figure you see, the figure you expect, and the rule behind it. Precise beats enthusiastic.
- Fixes to a tax table, a divisor, or a documented rule, with the source cited — the code already does this in comments, and so should you.
- Corrections to the written pages (`public/methodology.html`, `public/verification.html`, `public/pricing.html`) when a claim no longer matches the code.

## The contributor licence agreement

**One condition, and it matters.** By submitting a pull request you agree to the following, in plain words:

> You keep the copyright to your contribution. You grant Vincent Lee a perpetual, worldwide, non-exclusive, royalty-free, irrevocable licence to use, reproduce, modify, distribute, sublicense and **relicense** your contribution, including under commercial terms. You confirm you wrote it, or have the right to grant this, and that it carries no licence incompatible with the AGPL.

Why: AiRA is offered under two licences — the AGPL for everyone, and a commercial licence for companies that cannot meet it. That only works if one party holds the rights to every line. Without this grant, a single contributed patch would make the commercial licence impossible to offer for the whole project.

If you are not comfortable with that, the best help is a detailed bug report rather than a patch. Both are genuinely valuable.

Put this in the pull request description to confirm it:

> I agree to the contributor licence agreement in CONTRIBUTING.md.

## Code style

- Match the surrounding code. Small diffs, no drive-by refactors.
- Every number that comes from a published table gets a comment naming the source.
- A behavioural change gets a test that fails before it and passes after.
- Do not change a user-facing number without saying why in the pull request.

## What not to send

- Financial advice, or copy that implies a guaranteed outcome. This is an educational tool.
- Analytics, trackers, or anything that sends a user's plan off their device. "Your numbers never leave this browser" is a promise, not a tagline.
- Code you did not write and cannot licence.
