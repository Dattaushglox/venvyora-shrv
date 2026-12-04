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

## The flag: the screens on the v2 engine (local, not pushed)

`client/src/lib/sim/engine.js` is now a **facade**. The original engine moved, unchanged, to `lib/sim/engineV1.js` (`git mv`), and every other file still imports from `./engine.js`, so no screen changed.

| | |
|---|---|
| **Off (default)** | the original engine, byte for byte. A test asserts the facade's `analyse`, `decisionMap` and `runPath` deep-equal the original's on all three samples. |
| **On** | the v2 engine through `features/simulate/engine/legacy.js`, which keeps the original function names and result shapes (`mc`, `scenarios`, `sens`, `evidence`, `runPath`, `decisionMap`). `lib/sim/next.js` (strategies, failure causes, burn, cost breakdown, the council's figures) runs unchanged on top of it. |
| **Turn on** | `VITE_ENGINE=v2` at build time (or in `client/.env`), or `localStorage.setItem('vy.engine', 'v2')` and reload. `localStorage.removeItem('vy.engine')` turns it off. Settings, System status shows which engine is running. |

How a venture becomes a v2 model (`ventureToModel`): the venture's own assumptions keep their meaning (`price` is the order value, `unitCost` the flat cost per order, `platformFee` the commission, `marketSize` the reachable market, `capacity` the monthly capacity, `startupCost` the setup cost), plus a direct `cac` and a `referral`. Capital is split 70% at launch and 30% as a month-0 funding event, so the "funding late" shock can delay it. Shocks map `competitor` to `priceWar`, `supply` to `supplyCost`, `funding` to `fundingDelay`, and `slump` and `festive` to two new window shocks. To support this the engine gained opt-in features, each tested: a `cac` assumption used directly, `referral`, `paymentLag`, `marketing.refSpend` (CAC x (spend / refSpend)^0.4), a `capacityMonthly` assumption, and the `slump` and `festive` shocks. Nothing else changed in the default behaviour of the engine.

**On the three samples the flag-on numbers sit close to the original's** (survival within about 6 points, similar break-even, near-identical Evidence Score; the kitchen's verdict moves from Risky to Unproven). They are not identical, because the model is different. What stays different, so nobody is surprised:

- survival is reported through 36 months (`mc.survival`, so the screens' "survives three years" stays true) and through 24 months (`mc.survival24`, the new engine's definition)
- break-even is three months in a row with revenue >= costs, not the first profitable month; `dead` is still the first month cash is below zero
- a price rise lowers demand but does not also raise churn; a competitor shock cuts price and raises churn instead of raising CAC; the supply shock is +30% rather than +15%
- adoption follows a Bass curve (with `bass.replenish`, so churned customers rejoin the pool) and at most 30% of the reachable market ever tries it
- the buyer panel, council prices and experiments are not part of the old venture, so they do not feed the engine in this mode

## Shocks (11)

`shocks.js`. Demand shocks are data: `demand` multiplies new customers won, `units` the orders each active customer places; `to` makes a window, without it the shock lasts to the end. `tone` is `down` or `up`. Factors are our calibration choices.

| id | Months | Effect |
|---|---|---|
| priceWar | 6+ | price -15% (or the cheapest rival, never below half), churn +3 points |
| supplyCost | 4+ | variable cost x 1.3 |
| fundingDelay | all | every funding date + 6 |
| adCosts | 3+ | cost per visitor x 2 |
| commissionRise | 6+ | commission +5 points |
| slump | 8-13 | new customers and orders x 0.7 |
| festive (up) | 10-11 | new customers and orders x 1.25 |
| viral (up) | 6-7 | new customers x 2 |
| rivalEntry | 9+ | new customers x 0.8, no price cut |
| squeeze | 12-23 | new customers x 0.8, orders x 0.85 |
| channelLoss | 5-7 | new customers x 0.25, orders x 0.5 |

With the flag on, the screens' stress lab lists `legacy.js` `SHOCK_LIST` (exported by `lib/sim/engine.js` as `SHOCKS`): the original five with labels that match v2's magnitudes, plus viral, rivalEntry, squeeze and channelLoss. Flag off, the original list is unchanged. adCosts and commissionRise are not on the screens (the original venture has no cost-per-visitor or aggregator split).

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
3. **"No funding left"** became a bridge: a run fails when cash is below zero and the money due within the next 3 months (`BRIDGE_MONTHS`: funding plus receivables) does not cover the hole. Cash can be negative while a near round is pending (`negativeAt` records it; `runway` uses it). See "Loopholes closed".
4. **Trial share** defaults to 0.3 when there is no buyer panel (our calibration choice); a panel's `trialShare` replaces it.
5. **Price changes** use the panel's demand curve, or constant elasticity 1.5 without one.
6. **Raise at month 6** adds half the founder's cash at month 6 unless `raiseAmount` is given.
7. **Fixture numbers** are illustrative: benchmark values from plan pages 19–20, the rest AI guesses and labelled so.
8. **Bass p and q** are defaults (0.03, 0.38); no benchmark exists for them in the plan.

## Loopholes closed (5 Dec 2026)

Each has a test in `__tests__/loopholes.test.js` that fails on the old behaviour.

| # | Loophole | Before | Now |
|---|---|---|---|
| 1 | Far-off funding | Any funding event later in the plan (even ₹1 at month 35) meant a run could never fail, and the "funding delayed" shock and the Downturn's late funding never hurt | Below zero, a run survives only if the money due within 3 months (funding plus receivables) covers the hole |
| 2 | Market ceiling | Stacked demand multipliers (boom, festive, a deep price cut) could win more customers than the reachable market holds | Each person is won once (or, with `replenish`, the active base stays inside the market) |
| 3 | Unbounded price elasticity | Without a panel, a 95% price cut multiplied demand about 90x | Capped at 3x, the same ceiling as the panel curve |
| 4 | Zero or negative price policy | Infinite demand or free goods | Ignored; the founder's price is used |
| 5 | Payment fees | Charged on the list price, so a price war or a discount did not lower them | A share of the price actually charged |
| 6 | Negative or impossible inputs | A negative cost, a 140% food cost or a churn of 1.5 was accepted | The schema refuses negative values, percentages over 100 and rates over 1 |
| 7 | Short horizon | A 6-month model reported survival at month 6 and could be classed Resilient | `analyse` extends the horizon to month 24 at least |
| 8 | Evidence Score stuck at 0 | When survival is 0% or 100% at every tornado pin, all swings were 0, so the score stayed 0 (class stuck at Unproven) however much was tested | Weights fall back to the month-24 cash swing (`importance()` in bayes.js) |
| 9 | Default alive from one run | Read off the single median run | Judged across all runs: default alive when at least half break even before running out (`defaultAliveShare` is reported) |
| 10 | "Demand" failures never labelled | The yardstick was the median of all runs, dead ones included (0 customers), so once half had failed no failure could be "demand" | The median of the businesses still trading that month |
| 11 | Payback from a cheque | Cash back above the founder's stake counted as payback even when an investor's money put it there | Payback needs cash back at founder cash plus all funding received |
| 12 | Unit economics CAC | Ignored a direct `cac` assumption and the payment fee | Uses the same CAC and fees as the simulation |
| 13 | Run count | 0 runs returned undefined percentiles; a huge count froze the worker | A whole number from 1 to 50,000, else a clear error |
| 14 | Price only shrank the interested pool | When the marketing budget was the limit (both fixtures), a higher price lost no customers: doubling the price gave 100% survival and Strategies recommended Premium | The price factor scales the customers actually won, whichever limit binds (kitchen: x2 price now 76.6%, not 100%) |
| 15 | Demand shocks and scenarios did the same | A slump, a festive season or the scenarios' demand change only touched the interested pool, so on a marketing-bound business they changed nothing (festive showed +0 pts) | They scale the customers actually won. Downturn is now much harsher on the fixtures (kitchen 5.9%, D2C 9.3%): its -25% demand stacks with +40% CAC |

Effect on the two fixtures (3,000 runs, seed 7): survival unchanged (kitchen 72.4%, D2C 84.9%), class unchanged (Unproven: no experiments yet); failure causes now show some "demand" failures (kitchen 3%, D2C 1%) instead of 100% "cash". The fixtures have no later funding rounds, so loophole 1 does not touch them; it changes models with planned rounds and the legacy layer's 30% month-0 tranche under the "funding late" shock.
