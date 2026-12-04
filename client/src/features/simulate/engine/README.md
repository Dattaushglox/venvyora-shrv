# Simulation engine v2 (Stream A)

Plain JavaScript, no React, no LLM. Runs in a Web Worker (`worker.js`) and in Node tests. Seeded: the same model and seed always give identical output.
Brief: `Venvyora_Brief_Pratyus.pdf` · Plan: pages 5–6 (F4–F7), 8 (F9), 12–15.

```
npm --prefix client run test:engine      # node --test, no install needed beyond zod
```
Node 24 needs a glob, so the brief's `node --test <folder>` becomes `node --test "<folder>/*.test.js"` (the npm script does this).

## PR note for the integrator

- **Dependency added:** `npm --prefix client i zod` (BusinessModel schema).
- **Do not edit `client/src/lib/`** was respected: `lib/sim/engine.js` and `lib/sim/next.js` are untouched.
- **Entry point:** `analyse(model, opts)` in `index.js`. `opts.include: []` is the fast path for slider drags (main simulation, failure causes, diagnostics).
- **Worker:** `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`, post `{ id, model, opts }`, receive `{ id, ok, result }`. The result never carries raw runs. Debounce slider calls about 100 ms. Not yet wired into a screen (screens belong to Stream C).

## How to point `lib/sim/next.js` at the new engine (switch-over, Gate 1)

Keep the names and return shapes in `docs/features/next.md`; map inside `next.js`:

| `next.js` function | New engine source | Notes |
|---|---|---|
| `verdictOf(results)` | `outcomeClass({ survival, evidence, defaultAlive })` in `classify.js`, or `analyse().class` | Classes are now **Fragile / Unproven / Viable / Resilient** (the screen's older names: Rethink = Fragile, Risky = Unproven or Viable). `advice` has the text. |
| `failureAnalysis(venture)` | `analyse().causes` from `attribution.js` | `causes.causes` is `{ cash, demand, outcompeted }` as shares of failed runs; `mainRisk` is Cash / Demand / Competition; `cbInsights` is 38 / 35 / 20. The screen's `first[{ key: cash \| capacity \| market }]` maps from `summary.bottlenecks` (first limit per run, with `medianMonth`). |
| `compareStrategies(venture, { market })` | `analyse().strategies` (`strategies.js`) | `rows[]` has survival, `breakEvenP50`, `runwayP50`, `cashNeededP50`; `recommended` has `id` and `reason`. The fundraise is shown but never recommended. |
| `inMarket(venture, 'downturn' \| 'base' \| 'boom')` | `opts.scenario`, or `analyse().scenarios.{downturn,base,boom}` | Scenario values are in `scenarios.js`. |
| `burn(venture)` | `summary.burn` (monthly net of the realistic P50 run) | Positive is profit, negative is burn. |
| `costBreakdown(venture)` | `summary.pnl.realistic[11]` | Month-12 row: revenue, variable, fixed, marketing, profit, cash. |
| `vanWestendorp(answers)` | `vanWestendorp(answers)` in `vanwestendorp.js` | Same maths and return keys (`pmc`, `pme`, `opp`, `ipp`, `grid`, `curves`); `panelFromAnswers` builds the `panel` block. |
| `councilFromFigures`, `capVerdict` | unchanged | They read figures, not the engine. |
| Evidence Score | `analyse().evidenceScore`, `testNext` | 100 x sum of w x (1 - widthNow / widthStart); the screen's weights-by-source score is replaced. |

**Survival is defined once: not failed through month 24** (`summary.survival`, `summary.survivalCurve[23]`). The screens that used 36-month survival should read `summary.survivalCurve[35]` if they want it.

## Modules

| File | What it does |
|---|---|
| `schema.js` | Zod `BusinessModel`, `REQUIRED_KEYS` per template, source tags, key-name mapping from the plan's wording |
| `fixtures/` | Chennai cloud kitchen and millet-snacks D2C (benchmark values from plan pages 19–20) |
| `rng.js`, `pert.js` | mulberry32, per-run and per-assumption streams; PERT via Beta from two Gammas (Marsaglia–Tsang, Box–Muller) |
| `economics.js`, `shocks.js`, `scenarios.js` | unit economics per template; five shocks and three scenarios |
| `run.js` | one 36-month run: Bass adoption, capacity, failure that stays failed, break-even, first bottleneck |
| `montecarlo.js` | bands, survival curve, runway, cash needed, burn, best/realistic/worst P&L rows, break-even, bottlenecks |
| `attribution.js`, `classify.js` | why futures fail (demand, outcompeted, cash); the four outcome classes |
| `sensitivity.js`, `strategies.js`, `capital.js` | tornado on shared seeds; six strategies and a recommendation; capital solver |
| `vanwestendorp.js`, `bayes.js` | price range and demand curve; Beta-Binomial updating, Evidence Score, test-next |
| `index.js`, `worker.js` | `analyse()` and the worker wrapper |
| `insight.js`, `context.js` | from the agents' lenses (below); the grounding context for the server's decision engine |

## What was taken from the AI agents' work

- **Confidence report, not a score** (`insight.js`): five dimensions (inputs, precision, spread, stress, market), Low / Medium / High with the figures behind them, overall = the weakest. No composite number.
- **Unit economics** (stage or structural losses), **skew** (do good outcomes outweigh bad ones), **narrative** sentences for screen readers.
- **Recommendation never picks a fundraise**: deal mechanics should not decide what the business should do.
- **Priors never wider than the stated range** (`bayes.js`): logging an experiment narrows the fan chart instead of possibly widening it. The plan's prior of Beta(2, 48) against a 2% to 7% range would have done the opposite.
- **Per-assumption random streams**: adding an assumption never shifts another one's draws, so comparisons stay fair.
- **`context.js`**: emits the JSON the server's `POST /api/model/decide` and `/confidence` expect, so the engine's numbers reach the agents' decision engine.

## Interpretations and deviations (read these)

1. **Bass formula is the plan's, literally.** Each adopter counts once, so churned customers never return and survival falls sharply after the adoption peak (kitchen fixture: about 73% at month 24, much lower at month 36). `model.bass.replenish: true` lets churned customers rejoin the pool; it is off by default and tested.
2. **Tornado**: with the others "at likely" every run is identical, so survival is 0 or 1. The default mode keeps the others' uncertainty (swing = change in survival); `mode: 'likely'` is the literal reading and ranks by month-24 cash.
3. **"No funding left"**: a run fails when cash is below zero and no funding is still scheduled. Cash can be negative while a later round is pending (`negativeAt` records it; `runway` uses it).
4. **Trial share** defaults to 0.3 when there is no buyer panel (our calibration choice); a panel's `trialShare` replaces it.
5. **Price changes** use the panel's demand curve, or constant elasticity 1.5 without one.
6. **Raise at month 6** adds half the founder's cash at month 6 unless `raiseAmount` is given.
7. **Fixture numbers** are illustrative: benchmark values from plan pages 19–20, the rest AI guesses and labelled so.
8. **Bass p and q** are defaults (0.03, 0.38); no benchmark exists for them in the plan.
