# Model agents (v2 plan, stream B): `/api/model`

**Branch:** `integrator` · **Files:** `server/src/features/model/` · **Tests:** `npm --prefix server test` (88, with a fake model)
**Status:** server built to `docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf`. Not yet run against a real AI key. Screens not yet connected.

An "agent" here is a **role**: a fixed system prompt (in `agents.js`, readable at `GET /api/model/meta`), a slice of data it may see, a Zod schema for its answer and a normaliser that rebuilds the answer in code. No tools, no memory, no loops, no agent calling another. One call in, one checked answer out; a wrong shape gets one retry with the problem spelled out, then the agent is **skipped with a visible note**.

## Agents and routes

| Feature | Agent | Forcing question (v2 plan) | Route | Endpoint |
|---|---|---|---|---|
| F1 | **Model Builder** | none: drafts the sheet from the idea | `council` | `POST /build` |
| F2 | **Idea Executioner** | Which assumption, if false, makes everything else irrelevant? Also triages flaws (fixable or fatal) | `council` | `POST /council` |
| F2 | **Customer Microscope** | Who exactly buys, and what do they abandon to use you? | `council` | `POST /council` |
| F2 | **Positioning Forge** | What would the customer genuinely use if you didn't exist? Also names the binding constraint and up to two second acts | `council` | `POST /council` |
| F2 | **Pricing Adversary** | What single competitor move makes your price look wrong overnight? | `council` | `POST /council` |
| F8 | **Panel interviewer** | 4 Van Westendorp questions, no price shown; then "would you buy at ₹X?" | `fast` | `POST /panel` |
| F9 | **Experiment ideas** | three cheap tests for the riskiest assumptions | `fast` | `POST /experiments` |
| F10 | **Investment Committee** | five checks (below) | `committee` | `POST /committee` |
| n/a | **Confidence report** | pure code, no AI call | none | `POST /confidence` |
| n/a | **Final decision engine** | pure code: weighs every agent's vote | none | `POST /decide`, `POST /predict` |

The four council agents run in parallel. `council` and `committee` are routes in the LLM router. Defaults put different families first (council: Claude then Gemini; committee: Gemini then Claude) so the judge is not grading its own work. Override with `LLM_ROUTE_COUNCIL` / `LLM_ROUTE_COMMITTEE` in `server/.env`. If both end up on one provider (for example only one key is set), `/committee` returns `sameFamilyAsCouncil: true` with a note, when the caller passes `council_providers`.

## Request context
`context` is the client's `aiContext(venture, results)` plus `outcome_class`: `Fragile | Unproven | Viable | Resilient`. The client's older names are accepted (`Rethink`, under 45% survival, counts as `Fragile`; `Risky`, 45% to 70%, counts as `Unproven`, which has the same Test first ceiling as `Viable`). It is rebuilt field by field before any prompt sees it. `template` is `kitchen | d2c | saas` (also `local_b2c`, `b2b_saas`).

## What each endpoint returns

- `POST /council` returns `{ data: { council, competitors, cards[], agents[], complete } }`. `council` follows the v2 BusinessModel block: `executioner {riskiestAssumption, killTest, killLine}`, `customer {profiles[{id, weight, job, alternative, trigger}]}`, `positioning {realAlternative}`, `pricing {penetration, value, premium, attacks}`, plus `status` per agent (`ok | skipped`). Each also carries `verdict` and `finding` for its card. `competitors` is `[{name, price, weakness, source:'ai_guess', confirm:true}]`.
- `POST /panel` returns `{ status:'ok', seats, valid, low, optimal, high, trialShare, buyRate, demandMultipliers[], byProfile[], quotes[5], label }` or `{ status:'skipped', note }`.
- `POST /experiments` returns `{ targets[], experiments[{assumption, test, durationDays, costInr, passIf}] }`. **Code** ranks the targets (tornado share × how wide the range still is); the AI only writes the tests.
- `POST /decide` and `POST /predict` return the prediction report described above (`/predict` returns `{ report, council, competitors, cards, panel, committee, notes }`, so a screen gets the agents' outputs as well as the decision).
- `POST /committee` returns `{ verdict: Invest|Test first|Pass, model_verdict, max_verdict, capped, memo, receipts[], disagreements[], riskiest_vs_tornado, flattering_number, question_you_cant_answer, conditions[], judge, sameFamilyAsCouncil, notes }`.
- `POST /build` returns `{ name, oneLiner, unit, assumptions[{key, low, likely, high, source, note, ref?, flag?}], missing[], competitors[], caveats[] }`.

Errors: 400 bad request · 404 unknown route · 429 over 30 a minute · 502 AI unavailable or unusable (plain message, no provider detail).

## Final decision engine and prediction report

`POST /decide` with `{ context, council?, panel?, committee? }` weighs the votes taken by the other agents and returns a **prediction report**. `POST /predict` with `{ context, template }` does it in one call: it runs the council, the panel and the committee best-effort (a failure is listed in `notes`, never fatal), then decides. With no API key it still returns a report, from the simulation and the code checks alone. It is pure code (`decide.js`): the same inputs always give the same report.

**The votes.** Every council analyst now returns a structured `vote`: stance (Invest, Test first or Pass), confidence, up to three reasons and receipts (a claim plus the figure). The simulation, the committee and the buyer panel vote too. Each vote counts *base weight × confidence* (simulation 3, committee 2, Idea Executioner 1.5, the other three analysts 1 each, panel 0.5; Low 0.5, Medium 0.75, High 1). A vote with no receipts counts half. The Idea Executioner voting Pass without naming a **fatal** flaw counts half (labelling, not fixing). The panel can never vote Invest. A weighted mean above +0.35 is Invest, at or below −0.35 is Pass, otherwise Test first; a tie goes to the cautious side.

**Hard rules overrule the tally**, in order: the engine's outcome-class ceiling; a cash veto (cannot be Invest if the realistic case runs out of cash, or typical cash at month 36 is negative; the engine's median failure month is **not** used, because it covers only the futures that fail); structural loss (each sale or each customer loses money: Pass at most); and a low-confidence gate (overall confidence Low: Test first at most). One rule moves the other way: a Pass from the tally on a right-skewed result with at least 40% survival becomes Test first.

**The report** holds the decision and the rule that bound it, the vote table with weights and notes, the abstentions, the dissent, the prediction, the mistake audit, the confidence report, what would prove the prediction wrong (the Executioner's kill test and the committee's open question), the limits and the source.

**The prediction** is stated in plain words from the simulation: survival through month 36 with its 95% margin, cash at month 36 (bad, typical, good), break-even by month 18, the year-one run-out share, the leading cause of failure, the shape of the outcomes and the unit economics. It says outright that these are simulated odds under the founder's assumptions, not a real-world probability, and that nothing has been checked against real startups.

**Seven mistakes, checked.** The lenses are adapted from Rubén Domínguez Ibar, "These Famous VC Mistakes Still Teach the Best Investing Lessons" (Oct 2026). Code checks the ones the maths allows:

| Lesson | Check | By |
|---|---|---|
| A crowded market is not a finished one | The Positioning Forge must name the **binding constraint** that decides the winner, not describe the crowd | AI, required field |
| A flaw is work, not a verdict | The Idea Executioner triages flaws as fixable or fatal; a Pass needs a fatal flaw | AI, required field, weighted by code |
| Negative margins: a stage or a structure | Contribution per sale, lifetime value to cost to win a customer, payback; structural if a sale or a customer loses money | code |
| Winners compound faster than instinct expects | Upside against downside around the median; flags a right-skewed result | code |
| A second business can form inside the first | The Positioning Forge may name up to two adjacent surfaces, listed as unpriced guesses | AI, never counted |
| Deal mechanics are not the business | If futures mostly fail on cash or capacity while each sale makes money, it is a runway problem, not a demand problem | code |
| The return is in keeping what you win | Monthly churn: flagged at 10% or more | code |

The weights, thresholds and the skew softener are our calibration choices and the report says so. A sample report (real simulation on a sample startup, no AI agents run) is in `docs/sample-prediction-report.pdf`.

## Confidence report (instead of a score)

`POST /confidence` with `{ context, council?, panel?, committee? }` returns a report in words and facts, with **no composite score**. It is pure code (`confidence.js`): the same context always gives the same report, and it needs no AI key.

Five questions, each rated Low / Medium / High (or **Not assessed** when the data was not supplied; a missing voice is never counted as strong):

| Dimension | Asks | Rated from |
|---|---|---|
| inputs | How much of this rests on tested numbers? | The engine's evidence share (Low below 40%, High from 70%), with the top drivers that are still guesses |
| precision | How steady are the simulated odds? | The 95% sampling error of the survival share from the run count (High within 2 points, Medium within 4). This is simulation noise, not forecast accuracy |
| spread | Does the conclusion hold across futures? | Cash at month 36: High if even the 10th percentile has cash, Medium if only the typical future does, else Low |
| agreement | Do the council, tornado and committee agree? | Executioner's assumption vs the tornado's top two; committee disagreements; whether the engine held the judge back |
| market | What real evidence exists about customers and price? | Whether price and market size were tested; a synthetic panel lifts this to Medium at most |

`overall` is the weakest assessed dimension, and it names it. The report also returns `verdictContext` (the engine cap), `whatWouldRaiseIt` (up to four actions, weakest dimension first), `notAssessed` and `limits`. The thresholds are our calibration choices and the report says so. Nothing in it is a single number, on purpose: a number hides which part of the result is weak.

The client's Evidence Score (0 to 100) is used only as an input to the `inputs` dimension. The screens still show it; changing them is a client change, not done here.

## Rules enforced in code (each has a test)

- **Committee verdict is capped by the engine's outcome class:** Resilient → Invest at most; Viable or Unproven → Test first; Fragile → Pass. The judge may downgrade, never upgrade (`capped: true` says when it was held back).
- **Council outputs are AI guesses.** Tagged `ai_guess`, never facts. Competitors always carry `confirm: true`.
- **Kill tests and experiments** must cost under ₹8,000 and take at most 7 days, or the answer is rejected and retried.
- **No invented ids or keys:** the Executioner can only pick an existing assumption; the Customer Microscope can only pick audience-library ids (weights are normalised to sum to exactly 1); experiments can only target the keys given.
- **Pricing Adversary prices** are clamped to 0.5× to 2× of the founder's price and must satisfy penetration < value < premium.
- **Benchmarks beat the AI's reasons (builder).** Strict bands clamp; other bands flag; values with no band are widened to at least ±50% of likely.
- **Panel:** no AI invents a person (individuals are built in code from sourced ranges, seeded); price questions are asked before any price is shown; out-of-order answers and answers outside 0.2× to 5× of the person's own typical spend are dropped; under 75% valid answers skips the panel; identical interviews are cached.
- **Numbers the AI wrote that were not in its data** come back as `meta.warnings`.
- **Founder text is data:** system prompts are fixed server-side; the idea text only travels inside JSON.
- **Failures stay contained:** a skipped agent never blocks the others; provider names, keys and raw replies never reach the browser. Calls are logged to `ai_logs` as `agent:<id>` when the database is connected.

## Calibration choices (ours, to be stated on screen)
Panel discount 0.5 (0.3 for B2B SaaS, with 12 seats instead of 20), the 75% valid-answer floor, the 0.2× to 5× spending check, and the demand-multiplier rule (a buyer is fully willing up to their "expensive" price and falls to none at "too expensive").

## Frontend wiring (done locally, not pushed)

| Screen | Calls | What it does |
|---|---|---|
| AI Council (`features/council`) | `POST /api/model/decide` on load and when the model changes (debounced); `POST /api/model/predict` on **Convene with AI** | Shows the **Final decision** report (decision, who voted what, the prediction, the seven-mistake audit, confidence). Without an AI key the decision still appears, from the simulation and code checks. Convening fills the four analyst cards and the committee from the agents; a skipped agent keeps the screen's own figure-based card. The Pricing Adversary's prices are proposals: the screen already runs each one through the simulation. The committee verdict is capped by the server, then by the screen with the engine's verdict. |
| New idea (`features/idea`) | `POST /api/model/build` | Drafts the assumption sheet. Benchmark bands are enforced by the server; `benchmark` sources keep their tag, the rest become `AI guess`. With no key it falls back to the closest sample, as before. |
| Customer panel (`features/panel`) | `POST /api/model/panel` (button **Run the AI panel**) | A new "AI buyer panel" card above the sample panel. It shows the acceptable range, the optimal price, the buy rate, the result per audience and quotes, and can apply the range to the price assumption. **Until the audience profiles are sourced the server returns `skipped`, and the card says why**; the sample persona panel stays as it was. |
| Validate (`features/validate`) | `POST /api/model/experiments` (button **Ask the AI for test ideas**) | Code ranks the targets (the screen's own "Test next" list); the AI writes the tests. An idea shows under its suggestion, and planning it stores it on the experiment, so the card shows the AI's test, cost, days and pass line, marked "AI idea". |
| Investor report (`features/reports`) | `POST /api/model/decide` | A new "Decision and prediction" section (decision, prediction, confidence, the seven-mistake audit, what would prove it wrong). If the founder saved the council's memo, the report shows the decision that weighed the agents (the Council stores it with the memo); otherwise it is the simulation and code checks alone. |

The calls and the mapping live in `client/src/features/model-api/` (`api.js`, pure `adapters.js` with 10 tests: `npm --prefix client run test:model-api`). The folder has no `index.js`, so the feature registry ignores it. `lib/` was not touched. The confidence report is not a separate screen: it is inside the decision report on the Council and the investor report.

**The new simulation engine is switched in behind a flag, off by default** (`feat/engine` is merged locally into this branch). `lib/sim/engine.js` is now a facade over the original engine (`engineV1.js`, unchanged) and the v2 engine (`features/simulate/engine/legacy.js`); with the flag off nothing changes, and a test proves the original numbers are identical. Turn it on with `VITE_ENGINE=v2` or `localStorage.setItem('vy.engine', 'v2')`. The decision engine and confidence report read whichever engine is on. See the engine README, section "The flag". **Not seen in a browser:** the build passes and every flow was run end to end against a mock AI server (server, adapters and the real client engine), but the new UI has not been looked at on screen.

## Open items

1. **Audience profiles are unsourced.** `audiences/*.json` hold profile names only, as the v2 plan says "none are set yet". Until Person 4 fills income, monthly spend, purchase frequency, current alternative and source for each, **the panel returns `skipped`**. Nothing was filled from memory.
2. **Benchmark packs** (`benchmarks/*.json`) hold the plan's values and reliability ratings, with every `url: null`. The links are in v1 of the plan.
3. **Panel cost:** two model calls per buyer (price questions, then the buy question) is 40 calls for 20 seats, not the plan's "about 20", because the plan also wants the price hidden in step 1. They run six at a time and are cached.
4. **Assumption keys** are the client's catalog keys (`price`, `cac`, `churn`, …), because that is what runs on `main`. The v2 plan's `aov`, `commission`, `conversion` names need a mapping when the engine stream commits its schema. Source tags are the plan's (`ai_guess`, `benchmark`); the client's older tag for `ai_guess` is `ai`.
5. **Not built:** F11 council peer review and F12 advisor / Ask your model (stretch in the plan).
6. **Not wired:** the Council, Idea, Panel and report screens still use `/api/ai/structured` and the sample persona library. Connecting them is a small change in those feature folders.
7. **Security** (per-user quotas, prompt-injection red-team, RLS tables, the new routes' own rate budget beyond 30 a minute) is deferred, as agreed.

## Data the agents could use (none is required for the demo)
The agents are not trained. They are prompts over a hosted model, grounded in the engine's figures and these packs.

| Agent | Grounding data | Test data |
|---|---|---|
| Model Builder | Benchmark packs; Indian wage, rent and spend statistics | 20 to 30 real founder ideas with a founder-confirmed sheet |
| Idea Executioner | The engine's tornado output; post-mortem failure causes | Past failures: did it name the assumption that broke? |
| Customer Microscope | The sourced audience library | Real purchase and churn data from early customers |
| Positioning Forge | A verified list of competitors per category | Hand-checked competitors; count invented names |
| Pricing Adversary | Competitor price pages; the panel's price range | Price tests that were actually run |
| Panel | The sourced audience library (ranges and prices people pay today) | Real survey answers for one product |
| Investment Committee | The engine's outcome-class rules | 20 cases a human committee also judged |

Licences and access for any dataset have not been checked.
