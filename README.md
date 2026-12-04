# Venvyora — Team Midnight Syntax

**Test-drive a startup before spending a rupee.** (FinTech & Business Innovation track, PS3 / PS-FIN-02.)

Venvyora is for a first-time Indian founder who has an idea and some savings but no financial model. An AI Council of
four analysts researches the idea. 5,000 simulated futures show the odds of survival. Stress tests and market scenarios
show what breaks first. Real experiments update the odds. An AI investment committee writes the verdict.

> Most startups don't die from a bad idea. They die from assumptions nobody tested. CB Insights' study of 111
> post-mortems found the top causes were running out of cash (38%), no market need (35%) and being outcompeted (20%).
> Venvyora puts a number on each of those three risks before launch.

**The rule that makes it trustworthy:** the AI writes, argues and explains, and every number comes from deterministic,
tested code. Every assumption is a range with a visible source tag (Evidence · Your input · Benchmark · AI guess). The
investment committee only trusts claims the simulation backs.

Secondary users: incubators screening applicants and angel investors doing a first pass.

| Doc | What's in it |
|---|---|
| **README.md** (this file) | What Venvyora is, what's built, what's planned, how to run it |
| [`docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf`](docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf) | The full product and build plan (v2, 4 Dec 2026): features, models, sources, build split |
| [`DESIGN.md`](DESIGN.md) | Design system: tokens, type, components, screen notes, rules |
| [`SETUP_AND_DEPLOY.md`](SETUP_AND_DEPLOY.md) | Supabase + API keys, GitHub, Vercel + Render, demo-day checks |
| [`CLAUDE.md`](CLAUDE.md) | Rules for the parallel Claude sessions (read automatically by Claude Code) |
| [`docs/features/`](docs/features/) | One brief per feature; start from `_TEMPLATE.md` |

---

## Run it

**Windows, from the `venvyora` folder:**

1. Run `setup.bat` once. It installs the Node and Python packages and creates `client\.env` and `server\.env`.
2. Fill in the two `.env` files (see `SETUP_AND_DEPLOY.md`). You can skip this: with no keys the app runs in **demo mode**.
3. `npm run dev` starts the web app (5173), the API (5000) and the ML service (8000) together.
4. Open http://localhost:5173 and sign in with **`demo` / `demo123`**, or create an account.

**Easiest:** double-click `start-all.bat`. It sets everything up on the first run, then starts all three services.
To run the frontend only, double-click `start-frontend.bat`.

**Mac/Linux:** run `npm run setup`, create `ml-service/.venv` and `pip install -r requirements.txt`, then run `npm run dev:noml` and `npm run dev:ml:unix`.

To check what's connected, open **Settings → System status** in the app, or call `/api/health` (server features) and
`http://localhost:8000/health` (ML features).

---

## The founder journey

Eight screens take a founder from idea to investment memo, with one feedback loop:

```
1 New idea ─► 2 AI Council ─► 3 Assumptions ─► 4 Simulation ─► 5 Stress lab ─► 6 Strategies
                                                     ▲                                  │
                                                     └──── 7 Validate (real evidence) ◄─┘
                                                                   │
                                                                   ▼
                                                           8 Investment memo
```

Steps 1–6 and step 8 make up the must-have demo. Logging evidence in step 7 re-runs the simulation, and the memo always
reflects the latest run. Sign-in exists but is not part of the demo path.

## Features (plan v2)

| # | Feature | What the founder sees | Priority |
|---|---|---|---|
| F1 | Idea intake and model builder | A short form (idea, template, city, price, capital, marketing budget, team size), then **Build my model** | Must-have |
| F2 | AI Council | Four analyst cards (Idea Executioner, Customer Microscope, Positioning Forge, Pricing Adversary), each tagged *AI guess, please confirm* | Must-have |
| F3 | Assumption sheet and cost breakdown | Every driver as low / likely / high with unit, source tag and reason; startup vs monthly and fixed vs variable costs | Must-have |
| F4 | Simulation engine | Survival verdict, cash and revenue fan charts (P10/P50/P90 over 36 months), best / realistic / worst cards, burn bar, profit-and-loss table, default alive or dead | Must-have |
| F5 | Why it would fail | The share of failed futures that ran out of cash, had no demand or got outcompeted, shown next to the CB Insights shares | Must-have |
| F6 | Stress lab and market scenarios | Five shocks with survival before and after, Downturn / Base / Boom side by side, tornado chart, bottleneck log | Must-have |
| F7 | Strategy comparison | Six preset strategies on the same seeds, with the recommended one highlighted and its reason | Must-have |
| F8 | Customer panel | 20 synthetic buyers built from a sourced audience library; Van Westendorp price range; labelled *a first read, not real demand* | Differentiator |
| F9 | Validate | Log cheap experiments; the Beta-Binomial update narrows the fan chart and the Evidence Score rises | Differentiator |
| F10 | Investment Committee memo | A 3-page PDF with the verdict (Invest / Test first / Pass), capped by the engine's outcome class | Must-have |
| F11 | Council peer review | Each analyst flags the weakest claim in the others' work, without seeing names | Stretch |
| F12 | AI advisor and Ask your model | The LLM proposes policies that code simulates; a chat grounded in the simulation summary | Stretch |

If time runs short, cut in this order: F12, F11, F8 (fall back to template price points), then F9's LLM experiment ideas.
Never cut a required problem-statement item.

### How every line of PS-FIN-02 is covered

| Problem statement asks for | Where Venvyora answers it |
|---|---|
| Analyze target customers | F2 Customer Microscope; F8 customer panel |
| Estimate startup and operational costs | F3 cost breakdown with source tags |
| Identify competitors | F2 Positioning Forge: name, typical price, main weakness |
| Calculate pricing strategies | F7 penetration / value / premium, each simulated; F8 price range |
| Forecast revenue | F4 revenue fan chart and monthly profit-and-loss table |
| Profitability and break-even timelines | F4 break-even distribution, contribution margin, LTV:CAC |
| Modify demand, pricing, marketing, supply costs | F3 sliders; marketing spend drives new customers |
| Modify competitor activity | F6 price-war shock using the council's competitor prices |
| Modify available capital | F1 starting capital; capital solver |
| Simulate multiple scenarios | F4 5,000 runs; F6 Downturn / Base / Boom |
| Identify failure risks | F5 failure causes; F2 riskiest assumption |
| Detect resource bottlenecks | F6 first limit hit per run: capacity, marketing budget or cash |
| Recommend strategic decisions | F7 strategy comparison; F10 committee verdict |
| Best / worst / realistic dashboard | F4 three cards: P90 / P50 / P10 |
| Stress-test cash burn and market scenarios | F4 burn bar with runway; F6 scenario presets |

## How the numbers work

**Source tags.** Every assumption carries one of four tags, and the tag decides how wide its range is:

| Tag | Comes from | Range |
|---|---|---|
| Evidence | The founder's logged experiment, after the Bayesian update | Set by the data |
| Your input | Typed or slid by the founder | As entered |
| Benchmark | A published report in our benchmark pack, with a link | The report's range |
| AI guess | An LLM or council estimate with no benchmark | Widened to at least ±50%, marked "please confirm" |

**Each month, in each run:**

1. New customers = min(market adopters this month, marketing spend ÷ CAC + organic), capped by capacity.
   Adopters follow a Bass diffusion curve, and CAC = cost per visitor ÷ conversion.
2. Active customers = previous × (1 − churn) + new.
3. Revenue = active × orders per customer × order value × price multiplier × (1 − commission or fees).
4. Costs = variable + fixed + marketing.
5. Cash = previous + revenue − costs + any funding that month.
6. A run fails the first month cash goes below zero with no funding left, and it stays failed. Break-even is the first of three months in a row where revenue ≥ costs.

**Survival** is the share of runs that never failed through month 24.

**Outcome classes:**

| Class | Rule |
|---|---|
| Fragile | Survival below 40% |
| Unproven | Survival 40% or more, Evidence Score below 40 |
| Viable | Survival 40–70% with Evidence 40+, or above 70% with Evidence 40+ but not default alive |
| Resilient | Survival above 70%, Evidence 40+, default alive at P50 |

**Evidence Score** = 100 × Σ w × (1 − uncertainty now ÷ uncertainty at the start), where w is the assumption's share of
the tornado's total swing. It separates a bad idea from an unproven one.

**Statistical models** (plain JavaScript, tested, no training): Monte Carlo, PERT sampling, Bass diffusion, cohort
retention, one-at-a-time sensitivity (tornado), market scenarios, strategy comparison on common random numbers,
Beta-Binomial updating, Van Westendorp PSM, a rule-based failure classifier and a capital solver.

**LLM roles** (all through `server/src/lib/llm.js`, every output validated with Zod, with one retry and then a deterministic fallback):

| Role | Used by | First choice → fallback |
|---|---|---|
| Reasoning + JSON | F1 builder, F2 council, F12 advisor | Claude Sonnet 5.5 → Gemini 3.6 Flash |
| Judge | F10 committee (a different model family from the council) | Gemini 3.6 Flash → Claude Sonnet 5.5, flagged on the memo |
| Fast | F8 panel interviews, F9 experiment ideas | Groq Llama 3.3 70B → Gemini 3.6 Flash |
| Chat | F12 Ask your model | Groq Llama 3.3 70B → Gemini 3.6 Flash |

Templates: **Local B2C** (cloud kitchen, salon), **D2C product** (millet snacks, skincare), **B2B SaaS** (clinic
booking). Each template has a benchmark pack (`server/src/features/model/benchmarks/*.json`) and an audience library
(`server/src/features/model/audiences/*.json`). Every value in them carries a link.

---

## What's built today

The base build already runs end to end on the v1 engine (`client/src/lib/sim/`, currently 2,000 runs). The v2 streams
below extend it.

| Screen | Route | What it does | Without keys |
|---|---|---|---|
| Landing | `/` | Live mini-app, scroll story, feature overview | Works |
| Login | `/login` | Username + password | Demo accounts |
| Overview | `/app` | Survival %, cash fan chart, three futures, Evidence Score, break-even, bottleneck, what kills you | Works |
| New idea | `/app/new` | The AI drafts every assumption as a range, or you open a sample startup | Sample fallback |
| Assumptions | `/app/assumptions` | Editable low / likely / high with source and impact | Works |
| Simulator | `/app/simulate` | Price, marketing and capital sliders; 5 shocks; cash range, survival curve, decision map | Works |
| What kills you | `/app/risks` | Tornado, shocks one at a time, capacity bottlenecks, AI pre-mortem | Pre-mortem from figures |
| Validation | `/app/validate` | Experiments → record result → range narrows, Evidence Score updates | Works |
| Advisor | `/app/assistant` | Streaming chat grounded in the idea and simulation | Needs one LLM key |
| Investor report | `/app/reports` | One-page A4 memo with **Download PDF** | Works |
| System status | `/app/settings` | Live check of frontend, API, DB, LLMs, ML | — |
| Design system | `/app/design` | Live token and component reference | Works |

The finance-tracker screens from the starter (Import, Transactions, Scan receipt) are switched off with
`disabled: true` in their `index.js`.

## Build split (v2)

Three Claude sessions build in parallel against one contract: the Zod `BusinessModel` schema in
`client/src/features/simulate/engine/schema.js` and two fixtures (`chennai-cloud-kitchen.json`, `millet-snacks-d2c.json`).

| Stream | Folder | Builds |
|---|---|---|
| A · Engine | `client/src/features/simulate/engine/` | `rng` + `pert`, `run`, `montecarlo` + `worker`, `attribution` + `classify`, `shocks` + `scenarios`, `sensitivity` + `strategies`, `vanwestendorp`, `bayes`, `capital`, with tests on fixed seeds |
| B · AI | `server/src/features/model/` → `/api/model` | `build`, `council`, `panel`, `experiments`, `committee`; Zod on input and output; non-AI fallback on every route; tests with the LLM mocked |
| C · Screens | `client/src/features/{idea,council,simulate,stress,strategies,validate,panel}` | All screens, on fixtures first, then on the live engine and API at the first gate |
| Person 4 · Data and QA | `benchmarks/`, `audiences/`, fixtures | Sourced benchmark packs and audience libraries; keyboard-only demo run |
| Person 5 · Shipping | Cloud Run, `docs/SUBMISSION.md` | Deploy at each gate, pitch deck, submission |

There are three gates: engine in the UI, feature freeze, code freeze.

## Demo path (about 3 minutes)

1. Type the cloud kitchen idea. The council's four cards appear, and the model fills with tagged assumptions.
2. Simulate. Point at the survival odds, the main risk and the worst-case month when cash runs out.
3. Switch to Downturn. Survival drops, and the tornado shows which assumption matters most.
4. Open Strategies. The recommended strategy is shown with its survival next to today's.
5. Log "200 visitors, 14 orders". The fan narrows, the Evidence Score rises and the class moves up.
6. Open the investment memo: the verdict, one council-vs-simulation disagreement and the question you can't answer.

The percentages in the demo script are placeholders until the engine runs on the real fixtures.

## Honest limits (say these before a judge does)

- Synthetic personas are not real customers. F8 is labelled a first read, its buy rate is discounted, and F9 replaces it with real data.
- The council is still AI. Its competitors and prices are tagged AI guess, and the committee checks them against the engine.
- An LLM judging LLMs can share their blind spots. A different model family and a receipts-only remit reduce this risk but don't remove it.
- One-at-a-time sensitivity misses interactions. The full Monte Carlo still captures joint uncertainty.
- Benchmarks are averages, so the source and range are always shown and the founder can override them.
- The panel discount, scenario values and class thresholds are our calibration choices, and they are stated on screen.
- Out of scope: team and founder-market fit, valuation, cap table, marketplaces and hardware.

---

## Architecture

```
Browser (React, :5173) ──/api + JWT──► Express API (:5000) ──► Supabase (Postgres + Auth, RLS)
        │                                   ├──► ML service (FastAPI, :8000)
        │ sign-in (supabase-js)             └──► LLM providers via router (Claude, Gemini, Groq…)
        └──► Supabase Auth
        └ simulation runs in the browser (Web Worker), so it works with the API down
```

The browser never sees a secret key. In development, Vite forwards `/api` to port 5000, so there's no CORS setup.

## Repo map: features plug in, core stays put

```
client/src/
  features/<id>/        ← one folder per screen: index.js (route + menu entry) + pages + components
  features/registry.js  ← finds every features/*/index.js; builds routes, sidebar and titles
  components/ lib/ styles/   ← shared core (UI kit, venture state, sim engine v1, API client, tokens)
server/src/
  features/<id>/        ← index.js exports { id, router, tables } → mounted at /api/<id>
  lib/ routes/ middleware/   ← core: LLM router, Supabase, ai/ml/data routes, auth
ml-service/app/
  features/<name>.py    ← defines `router` → reached as /api/ml/<name>/...
supabase/
  schema.sql            ← core tables; migrations/NNN_<feature>.sql per feature (add-only)
docs/features/          ← one brief per feature (_TEMPLATE.md)
```

## Adding a feature

1. Write `docs/features/<id>.md` from `_TEMPLATE.md` (goal, demo path, API contract, tables).
2. Copy `client/src/features/_example` to `client/src/features/<id>`, edit its `index.js` (id, path, label, icon, order) and delete `disabled`. The screen then appears in the menu.
3. For the API, copy `server/src/features/_example` → routes at `/api/<id>/...`.
4. For ML, copy `ml-service/app/features/_example.py` to `<id>.py` → `/api/ml/<id>/...`.
5. For tables, copy `supabase/migrations/_template.sql` to `NNN_<id>.sql` and list the tables in the server feature's `tables`.
6. Before pushing, check that the screen has an empty state and useful error messages, works at 1440 and 1100 px, and that `npm --prefix client run build` passes.

## Team rules

- Branch from `main` as `feat/<id>`, commit as `feat(<id>): what changed`, and push often. One person (the integrator) merges.
- Only touch your feature folders. Changes to shared core go through the integrator (see `CLAUDE.md`).
- `.env` files are git-ignored, so share keys over DM. The Supabase **service_role key never goes in `client/.env`**.
- Don't invent numbers in the UI or the pitch. Every figure is either from data or labelled as a sample.
