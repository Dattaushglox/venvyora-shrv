# Model agents (v2 plan, stream B): `/api/model`

**Branch:** `feat/model` (merged from `integrator`) · **Files:** `server/src/features/model/` · **Tests:** `npm --prefix server test` (72, with a fake model; no key needed)
**Status:** server built to `docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf`. Not yet run against a real AI key. Screens not yet connected.

An "agent" here is a **role**: a fixed system prompt (in `agents.js`, readable at `GET /api/model/meta`), a slice of data it may see, a Zod schema for its answer and a normaliser that rebuilds the answer in code. No tools, no memory, no loops, no agent calling another. One call in, one checked answer out; a wrong shape gets one retry with the problem spelled out, then the agent is **skipped with a visible note**.

## Agents and routes

| Feature | Agent | Forcing question (v2 plan) | Route | Endpoint |
|---|---|---|---|---|
| F1 | **Model Builder** | none: drafts the sheet from the idea | `council` | `POST /build` |
| F2 | **Idea Executioner** | Which assumption, if false, makes everything else irrelevant? | `council` | `POST /council` |
| F2 | **Customer Microscope** | Who exactly buys, and what do they abandon to use you? | `council` | `POST /council` |
| F2 | **Positioning Forge** | What would the customer genuinely use if you didn't exist? | `council` | `POST /council` |
| F2 | **Pricing Adversary** | What single competitor move makes your price look wrong overnight? | `council` | `POST /council` |
| F8 | **Panel interviewer** | 4 Van Westendorp questions, no price shown; then "would you buy at ₹X?" | `fast` | `POST /panel` |
| F9 | **Experiment ideas** | three cheap tests for the riskiest assumptions | `fast` | `POST /experiments` |
| F10 | **Investment Committee** | five checks (below) | `committee` | `POST /committee` |
| n/a | **Confidence report** | pure code, no AI call | none | `POST /confidence` |

The four council agents run in parallel. `council` and `committee` are routes in the LLM router. Defaults put different families first (council: Claude then Gemini; committee: Gemini then Claude) so the judge is not grading its own work. Override with `LLM_ROUTE_COUNCIL` / `LLM_ROUTE_COMMITTEE` in `server/.env`. If both end up on one provider (for example only one key is set), `/committee` returns `sameFamilyAsCouncil: true` with a note, when the caller passes `council_providers`.

## Request context
`context` is the client's `aiContext(venture, results)` plus `outcome_class`: `Fragile | Unproven | Viable | Resilient`. The client's older names are accepted (`Rethink` and `Risky` count as `Fragile`). It is rebuilt field by field before any prompt sees it. `template` is `kitchen | d2c | saas` (also `local_b2c`, `b2b_saas`).

## What each endpoint returns

- `POST /council` returns `{ data: { council, competitors, cards[], agents[], complete } }`. `council` follows the v2 BusinessModel block: `executioner {riskiestAssumption, killTest, killLine}`, `customer {profiles[{id, weight, job, alternative, trigger}]}`, `positioning {realAlternative}`, `pricing {penetration, value, premium, attacks}`, plus `status` per agent (`ok | skipped`). Each also carries `verdict` and `finding` for its card. `competitors` is `[{name, price, weakness, source:'ai_guess', confirm:true}]`.
- `POST /panel` returns `{ status:'ok', seats, valid, low, optimal, high, trialShare, buyRate, demandMultipliers[], byProfile[], quotes[5], label }` or `{ status:'skipped', note }`.
- `POST /experiments` returns `{ targets[], experiments[{assumption, test, durationDays, costInr, passIf}] }`. **Code** ranks the targets (tornado share × how wide the range still is); the AI only writes the tests.
- `POST /committee` returns `{ verdict: Invest|Test first|Pass, model_verdict, max_verdict, capped, memo, receipts[], disagreements[], riskiest_vs_tornado, flattering_number, question_you_cant_answer, conditions[], judge, sameFamilyAsCouncil, notes }`.
- `POST /build` returns `{ name, oneLiner, unit, assumptions[{key, low, likely, high, source, note, ref?, flag?}], missing[], competitors[], caveats[] }`.

Errors: 400 bad request · 404 unknown route · 429 over 30 a minute. An AI that is missing or unusable is **not** an error: see below.

## Without AI: fallbacks (`fallbacks.js`)

Every AI route works with no API key. If the AI is missing, fails or gives nothing usable, the route still answers **200 in the same shape**, with `data.status: "fallback"` and a `data.note` saying why ("No AI key is set…" or "The AI did not give a usable answer…"). Successful AI answers carry `data.status: "ok"`. A bad request is still a 400; the fallback never hides one. Screens should show the note and an "AI not used" tag when `status` is `fallback`.

| Route | Fallback | Where the numbers come from |
|---|---|---|
| `/build` | The template's sample model (`defaults/<template>.json`, copied from `client/src/lib/sim/templates.js`) | Every value tagged `sample`, except the founder's price (`your_input`) and keys with a strict benchmark band (clamped, tagged `benchmark`, with `ref`). Adds a caveat if the founder's price is more than 2× away from the sample's |
| `/council` | Built from the figures. Each agent's status is `fallback` or `skipped` | Executioner: the top tornado driver that has not been tested, the kill test from the experiment library, and a kill line at the bad end of the founder's own range. Positioning: the sheet's competitors with `price: null`. Pricing: −15%, current and +20% of the founder's price (`source: "rule"`, the same steps as Strategies). The Customer Microscope is always `skipped`: no figure says who buys |
| `/experiments` | The experiment library (`defaults/experiments.json`) for the code-ranked targets | Library cost and duration, unchanged (some take longer than 7 days). `source: "library"` |
| `/committee` | A memo written by rules from the context | Verdict = the engine's ceiling, but never `Invest`: `Test first` at most, `Pass` for Fragile, because no judge checked the receipts. Receipts quote only `results.*` fields that were sent. `judge: null`, `model_verdict: null`, `flattering_number` may be `null` |
| `/panel` | Already returns `status: "skipped"` with a reason | n/a |

Shape differences from the AI answer, all because the AI is what would supply them:
- council: `customer` is missing; `positioning.realAlternative` and each competitor's `price` are `null`; `pricing.attacks` is `[]`.
- committee: `judge`, `model_verdict` and possibly `flattering_number` are `null`.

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
