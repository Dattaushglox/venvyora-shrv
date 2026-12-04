# Agents: six roles, one fixed pipeline

**Branch:** `integrator` · **Files:** `server/src/features/agents/` · **Status:** server built and tested with a mocked model; not yet run against a real key.

An "agent" here is a **role**: a fixed system prompt, a slice of data it may see, and a cleaner that rebuilds its answer field by field.
No tools, no memory, no loops, no agent calling another agent. One call in, one checked answer out. The order they run in is ordinary code (`runner.js`).

## The six roles

| # | Agent | One job | Sees | Returns | Route |
|---|---|---|---|---|---|
| 1 | **Model Builder** | Draft the assumption sheet for a new idea | idea, city, type, optional price and capital, benchmark pack | `assumptions[{key, low, likely, high, source, note, ref?, flag?}]`, competitors, caveats | `reason` |
| 2 | **Executioner** | Find the one assumption most likely to kill the business and the cheapest test for it | assumptions, results, failure causes | `headline, points, assumption, experiment{test, pass_if}` | `json` |
| 3 | **Customer Microscope** | Say who buys, how often, and what makes them leave | demand-side assumptions, results | `headline, points, segments[{who, frequency, leaves_when}]` | `json` |
| 4 | **Positioning Forge** | Name the real alternatives the customer uses today | idea, known competitors, price | `headline, points, competitors[{name, note, source:'ai', confirm:true}]` | `json` |
| 5 | **Pricing Adversary** | Attack the price and propose multipliers for the engine to test | price, cost and demand assumptions, results, strategies | `headline, points, multipliers[{mult 0.5..2, reason}]` (never rupee prices) | `json` |
| 6 | **Judge** | Give the committee verdict, memo and conditions | results, strategies, the four analysts' cleaned answers | `verdict, model_verdict, capped, memo, conditions` | `reason` |

Pipeline: `executioner + microscope + forge + pricing` run in parallel, then the `judge` reads only their cleaned answers. The Model Builder runs on its own, before a venture exists.

## Rules enforced in code (each has a test)

- **The engine has the last word.** `verdict = min(judge, engine_verdict)`. `capped: true` tells the UI when that happened.
- **The AI never writes a number the engine did not give it.** After every call, numbers in the answer are compared with the data it was given; strangers are returned as `meta.warnings`.
- **Benchmark bands beat the AI's reasons.** Strict bands (cloud-kitchen commission) are clamped. Soft bands are flagged `outside benchmark`. Values with no benchmark are tagged `ai` and widened to at least ±50% of likely.
- **No invented keys.** The Executioner can only pick an existing assumption key; the Pricing Adversary's multipliers are clamped to 0.5 to 2; unknown assumption keys from the builder are dropped.
- **Founder text is data.** The system prompt is fixed server-side; the founder's text only ever travels inside a JSON user message. The request context is rebuilt field by field before any prompt sees it.
- **Failures are contained.** One failed analyst is reported and skipped; the judge still runs. Provider names, keys and raw responses never reach the browser.
- **Replayable.** Every call returns `prompt_version`, provider, model and latency; calls are written to `ai_logs` as `agent:<id>`.

## API

`GET /api/agents/roles` lists the agents with their **exact system prompts**.

`POST /api/agents/council` with `{ "context": <aiContext(venture, results) + strategies, failure_causes, engine_verdict> }` returns
`{ data: { analysts: { executioner, microscope, forge, pricing }, judge, engine_verdict, complete, agents[] } }`. `analysts` and `judge.verdict/memo/conditions` match the shape the Council screen already reads (`next.md`).

`POST /api/agents/run/:agent` (`executioner|microscope|forge|pricing|judge`) with the same body returns `{ data, meta }`.

`POST /api/agents/build` with `{ idea (20 to 1500 chars), city, template: kitchen|d2c|saas, price?, capital? }` returns `{ data, meta }`.

Errors: 400 bad request · 404 unknown agent · 429 over 20 a minute · 502 AI unavailable or unusable (plain message, no provider detail).
The Council screen keeps working with no key: it already falls back to the council written from the simulation figures.

## Benchmark packs

`server/src/features/agents/benchmarks/{kitchen,d2c,saas}.json`, copied from the v2 plan's Benchmark sources tables with the plan's own reliability ratings.
**Open:** every `url` is `null`. Whoever has the PDF links should paste them in; the UI can then show the link next to the number.
Monthly SaaS churn is derived from the annual figures (formula in the file).

## Data: what to use, and what "training" means here

The six agents are **not trained**. They are prompts over a hosted model, grounded in the engine's figures and these packs. Nothing below is required for the demo. In order of value:

| Agent | Grounding data (no training) | Evaluation set (to test it) | Only if you ever train or fine-tune |
|---|---|---|---|
| Model Builder | Benchmark packs per business type; RBI/MoSPI/NSSO for wages, rents, household spend; Indian D2C and SaaS benchmark reports | 20 to 30 real founder ideas with a founder-confirmed sheet; score range coverage and benchmark violations | Pairs of (idea, confirmed assumption sheet) from real founders |
| Executioner | Tornado output from the engine; post-mortem collections (CB Insights, Inc42) as a written checklist of failure causes | Past failed startups: did it name the assumption that actually broke | Post-mortems labelled with root cause |
| Customer Microscope | Survey or panel data on the target segment; platform order-frequency reports | Real purchase-frequency and churn from early customers | Founder cohort data: month, new, lost, orders |
| Positioning Forge | A maintained list of Indian competitors per category (MCA filings, Tracxn or Crunchbase exports, app-store listings) | Hand-checked list of real competitors per sample idea; count invented names | Not needed; retrieval over a verified list is better than training |
| Pricing Adversary | Van Westendorp survey answers; competitor price pages | Price tests that were actually run and their conversion | Price-test logs with conversion |
| Judge | The engine's verdict rules; investor memo examples | Do verdicts match the engine's and a human committee's on 20 cases | Not needed; the engine caps it |

Dataset names, licences and access have **not** been checked. For the roadmap's separate trained models (survival, retention, demand) see `stress-lab.md` in the validator docs: Crunchbase, IBM Telco churn, UCI Online Retail II. Those are different from these six agents.

## Not done yet

- The Council and idea screens still call `/api/ai/structured`; wiring them to `/api/agents/*` is a small client change in `client/src/features/council` and `idea`.
- Run once against a real key and read the answers; the tests use a fake model.
- Persona answers for the customer panel are still the sample library in `client/src/features/panel/personas.js`.
- Security items deferred by the team: schema library (Zod), per-user quotas, prompt-injection red-team, RLS tables.
