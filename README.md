# ✦ Venvyora — Team Midnight Syntax

**AI-powered startup validation and market simulation** (FinTech & Business Innovation track, PS3).
A founder describes an idea; the AI drafts an assumption sheet where every number is a range with a source;
a deterministic engine runs 2,000 simulated futures over 36 months; the app shows survival, break-even,
best / realistic / worst cases, what kills the business, shocks, capacity bottlenecks and the best price × marketing plan;
cheap experiments turn guesses into facts and raise the **Evidence Score**. Web app first; Electron and mobile later if time allows.

**Rule:** the AI drafts, researches and explains. It never produces a number that skips the assumption sheet.

Full product and build plan: [`docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf`](docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf) · System design: [`docs/system-design.png`](docs/system-design.png)

> **The problem.** Most founders find out their idea doesn't work after the money is spent. A spreadsheet gives one
> forecast, and that forecast is always wrong. Venvyora shows the whole range of futures, what decides between them,
> and the cheapest test that would tell you which future you're in.

## User flow

1. **Describe the idea** (or open a sample: millet-bowl cloud kitchen, Chennai · natural-skincare D2C, Bengaluru · clinic-scheduling SaaS, Coimbatore).
2. **AI drafts the assumption sheet, then shows "Here's what I understood".** Price, CAC, churn, market size, unit cost, capacity, fixed costs and more, each as a low / likely / high range tagged with its source. Every number the founder wrote is shown with their own words (checked word for word in code), benchmark values carry a source link, and at most two questions ask for numbers only the founder knows.
3. **Review and edit** every range. Nothing reaches the engine without passing through this sheet.
4. **Simulate.** 2,000 futures × 36 months gives survival %, a cash fan chart, break-even and best / realistic / worst cases.
5. **Change decisions.** Use the price, marketing and capital sliders, toggle 9 market shocks, and read the decision map (the best price × marketing plan).
6. **See what kills you.** Tornado sensitivity, shocks one at a time, capacity bottlenecks and an AI pre-mortem.
7. **Validate.** Run a cheap experiment on the riskiest, least-proven assumption, record the result, watch the range narrow and the Evidence Score rise.
8. **AI Council and decision.** Four analysts and an investment committee argue from the figures; one decision (Invest / Test first / Pass) comes out, never better than the engine's outcome class allows.
9. **Investor report.** A one-page memo with the decision and outcome class, exported as a PDF.

## How the engine works (`client/src/lib/sim/engine.js`)

Engine **v2** (`client/src/features/simulate/engine/`) is the default: Bass adoption, 14 loophole fixes, default-alive check, outcome classes, nine shocks. `localStorage vy.engine = v1` switches back to the original engine.

| Step | Method |
|---|---|
| Random numbers | Seeded PRNG (mulberry32): the same inputs always give the same answer, so results can be reproduced |
| Uncertainty | Every assumption is sampled from a **triangular distribution** (low, likely, high) |
| Simulation | **Monte Carlo**: 2,000 runs × 36 monthly steps, entirely in the browser |
| Acquisition | paid customers = marketing ÷ CAC × remaining market × price-demand factor × season; referrals = referral rate × customers × remaining market (S-curve saturation) |
| Marketing returns | CAC rises with spend: CAC × (spend ÷ reference spend)^0.4, which gives diminishing returns |
| Pricing | Constant-elasticity demand: demand × price multiplier^−1.5; churn rises with price |
| Retention | customers(t) = customers(t−1) × (1 − churn) + paid + referred |
| Operations | Units sold = min(demand, capacity); unmet demand is logged as a capacity bottleneck |
| Cash | Revenue − unit costs − platform fee − fixed costs − marketing, with payment lag (receivables) and one-time startup cost |
| Failure | A run fails in the first month its cash goes below zero; survival = runs that never fail in 36 months |
| Outputs | P10 / P50 / P90 cash and revenue per month, survival curve, break-even, median month of failure, bottleneck share |
| Shocks | Competitor price cut, supply costs +30%, funding 6 months late, main channel lost, demand slump, new rival, spending squeeze, viral moment, festive season |
| Sensitivity | One-at-a-time **tornado**: each assumption at its bad and good end, others at likely, measuring month-24 cash |
| Decision map | Grid of 6 price × 5 marketing levels, each a 250-run Monte Carlo on a shared seed; best plan = highest survival |
| Evidence Score | Σ (tornado share of assumption × evidence weight of its source) × 100, where Tested = 1, Benchmark = 0.6, You = 0.3, AI guess / Sample = 0.1 |
| Outcome class | Fragile (survival < 40%), Unproven (Evidence < 40), Viable, Resilient (survival > 70%, Evidence ≥ 40, default alive). It caps the decision: Resilient → Invest at most, Viable / Unproven → Test first, Fragile → Pass |

## AI in the product

- An **LLM router** (`server/src/lib/llm.js`) sends each task to an ordered list of models and falls back to the next one on failure or timeout.
  Defaults: **Gemini 3.5 Flash on Vertex AI** (Mumbai, then global) for every structured, chat and reasoning task, then
  **Gemini 3.6 Flash** (AI Studio key), then **Groq gpt-oss-120b**; Groq **gpt-oss-20b** leads quick health checks.
  Claude on Vertex is off unless `VERTEX_CLAUDE_ENABLED=true`. Any route can be overridden in `.env` (`LLM_ROUTE_<TASK>`).
- The agents (Model Builder, four analysts, committee, experiments) live in `server/src/features/model` (`/api/model/*`).
  A code-only decision engine (`/api/model/decide`) weighs their votes and the simulation, and caps the result by the outcome class.
- Numbers the founder writes are checked in code (`stated.js`): the AI must quote the founder's words, or the number is dropped.
  Per-day or per-week figures for capacity, fixed costs and marketing are converted to per month.
- Benchmark packs (`server/src/features/model/benchmarks/*.json`) carry a source link and check date for every value.
- Every AI call is grounded in `aiContext(venture, results)`: the assumption sheet plus the simulation output.
- AI output is structured JSON, tagged **AI guess**, and can only change a range on the sheet. It never writes a result.
- With no API keys, the app runs in demo mode and falls back to the closest sample.

## Tech stack

**Frontend:** React 19, Vite 8, Tailwind CSS 4, React Router 7, Recharts, GSAP, Lucide.
**Backend:** Node.js, Express 5, Helmet, express-rate-limit, Multer.
**Database and auth:** Supabase (Postgres, Auth, row-level security, realtime).
**ML service:** Python, FastAPI, NumPy, pandas, scikit-learn.
**AI:** Gemini on Vertex AI and AI Studio, gpt-oss on Groq, OpenRouter, Claude, Ollama, through one router.
**Deploy:** Vercel (web) and Render (API and ML) via `render.yaml`.

## Security

- **Secrets stay on the server.** LLM and Supabase service keys live in `server/.env` (git-ignored); the browser never sees them.
- **Auth:** Supabase Auth with JWT, checked by the API's `requireAuth` middleware.
- **Data isolation:** Postgres row-level security on every table; `/api/data/<table>` only serves an allow-list of tables.
- **HTTP hardening:** Helmet security headers, CORS limited to `CLIENT_ORIGIN` when it is set (deployment), rate limiting on AI endpoints (60 requests a minute).
- **AI containment:** model output must be valid JSON for the expected shape (one retry, then fallback); models have no tools and cannot write results.
- **Reproducibility:** seeded simulation, so any number in a report can be re-run and checked.

## Built after the PS review

- **Strategies:** six presets (lean launch, balanced, aggressive marketing, premium, value, raise at month 6) on the same futures, Downturn / Base / Boom markets, and a recommended plan (the safest one that still grows; the fundraise is never recommended).
- **Customer panel:** a persona library answers four Van Westendorp price questions before seeing your price; the acceptable range can be applied to the price assumption.
- **AI Council:** four analysts (Executioner, Customer Microscope, Positioning Forge, Pricing Adversary) and an investment-committee judge whose verdict can never beat the engine's.
- **Overview:** verdict incl. **Unproven** (high survival, low evidence), P10 / P50 / P90, monthly burn, startup vs running costs, what runs out first, why futures die.
- **Landing:** a 3D WebGL2 ledger of simulated futures behind the whole page, moved by scroll and by section.
- New-feature figures come from `client/src/lib/sim/next.js` (contract in [`docs/features/next.md`](docs/features/next.md)); the engine owners replace its internals without changing the screens.

Added in the integrator pass (branch `hritik`, Dec 5):

- **Engine v2 on by default**; one verdict per reader: outcome class on founder screens, one Invest / Test first / Pass decision on the Council and the report.
- **"Here's what I understood" card** on New idea, with stated numbers checked word for word and at most two questions.
- **Sourced benchmark packs** with links and check dates; the assumption sheet links each benchmark.
- **AI routing** on Vertex Gemini 3.5 Flash first, with AI Studio and Groq fallbacks.
- **Supabase**: migrations `000_core.sql` and `001_ventures.sql` applied; ideas save per user with row-level security.

Still open: the Bayesian update in engine v2 is not yet wired to the Validation screen, and failure labels are still added after the run.

| Doc | What's in it |
|---|---|
| **README.md** (this file) | What's built, how to run it, where things live |
| [`DESIGN.md`](DESIGN.md) | Design system: tokens, type, components, screen notes, rules |
| [`SETUP_AND_DEPLOY.md`](SETUP_AND_DEPLOY.md) | Supabase + API keys, GitHub, Vercel + Render, demo-day checks |
| [`CLAUDE.md`](CLAUDE.md) | Rules for the Claude sessions (read automatically by Claude Code) |
| [`docs/features/`](docs/features/) | One brief per feature; start from `_TEMPLATE.md` |

---

## Run it

**Windows, from the `venvyora` folder:**

1. `setup.bat` once. It installs Node and Python packages and creates `client\.env` and `server\.env`.
2. Fill in the two `.env` files (see `SETUP_AND_DEPLOY.md` and `server/.env.example`). You can skip this: with no keys the app runs in **demo mode**.
   - `server/.env`: `VERTEX_PROJECT`, `VERTEX_API_KEY`, `VERTEX_LOCATION=asia-south1`, `GEMINI_API_KEY`, `GROQ_API_KEY`,
     `SUPABASE_URL` (exactly `https://<ref>.supabase.co`), `SUPABASE_ANON_KEY` (publishable key), `SUPABASE_SERVICE_ROLE_KEY` (secret key).
   - `client/.env`: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the same URL and publishable key). Never the secret key.
   - Supabase: run `supabase/migrations/000_core.sql` then `001_ventures.sql` in the SQL Editor, and turn **off**
     Authentication → Sign In / Providers → Email → **Confirm email** (usernames map to `@users.venvyora.app` addresses that receive no mail).
3. `npm run dev` starts the web app (5173), the API (5000) and the ML service (8000) together.
4. Open http://localhost:5173 and sign in with **`demo` / `demo123`**, or create an account.

**Easiest:** double-click `start-all.bat`. It sets everything up on first run, then starts all three services.
Frontend only: double-click `start-frontend.bat`. Imports still work, because they run in the browser.
Mac/Linux: `npm run setup`, create `ml-service/.venv` and `pip install -r requirements.txt`, then `npm run dev:noml` + `npm run dev:ml:unix`.

Check what's connected at **Settings → System status** in the app.

---

## What's built

| Screen | Route | What it does | Without keys |
|---|---|---|---|
| Landing | `/` | "Test the idea, *before the money.*" 3D futures ledger behind the page, live mini-app, scroll story (Describe → Source → Stress → Validate), feature bento | ✅ |
| Login | `/login` | Username + password; the left panel streams simulated futures | ✅ demo accounts |
| Overview | `/app` | Outcome class (Fragile / Unproven / Viable / Resilient), survival %, cash fan chart with P10/P50/P90, three futures, Evidence Score, monthly burn, where the money goes, what runs out first | ✅ |
| Customer panel | `/app/panel` | Sample persona panel answers four Van Westendorp price questions before seeing your price → acceptable range, optimal price, try share → apply to the price assumption | ✅ |
| New idea | `/app/new` | Describe the idea → AI drafts every assumption as a range → "Here's what I understood" card (your numbers in your words, benchmark links, up to two questions) · or open a sample startup | ✅ (sample fallback, questions still asked) |
| Assumptions | `/app/assumptions` | Editable low / likely / high, source (You · AI guess · Benchmark · Tested · Sample), how much each drives the outcome | ✅ |
| Simulator | `/app/simulate` | Price, marketing and capital sliders; stress lab (9 shocks); cash range, survival curve, three futures; decision map; recommendations | ✅ |
| Strategies | `/app/strategies` | Six strategies on the same futures (common random numbers), Downturn / Base / Boom, recommended plan = safest that still grows, survival-vs-growth chart | ✅ |
| What kills you | `/app/risks` | Tornado (sensitivity), shocks one at a time, capacity bottlenecks, what runs out first, why futures die, AI pre-mortem | ✅ (pre-mortem from figures) |
| Validation | `/app/validate` | Riskiest × least-proven assumptions → cheap experiments → record result → range narrows, survival and Evidence Score update | ✅ |
| AI Council | `/app/council` | Executioner, Customer Microscope, Positioning Forge, Pricing Adversary + investment-committee vote → ONE decision (Invest / Test first / Pass) from the decision engine, capped by the outcome class; memo goes into the investor report | ✅ (live AI needs a key) |
| Investor report | `/app/reports` | One-page A4 memo headed by the decision and outcome class + **Download PDF**; optional AI-written summary | ✅ |
| System status | `/app/settings` | Live check of frontend, API, DB, LLMs, ML | — |
| Design system | `/app/design` | Live token and component reference | ✅ |

Finance-tracker screens from the base build (Import, Transactions, Scan receipt) are switched off with `disabled: true`
in their `index.js`; delete the line to bring one back.

**Engine** (`client/src/lib/sim/`): `engine.js` (monthly model, Monte Carlo, scenarios, sensitivity, decision map, Evidence Score),
`templates.js` (assumption catalogue, 3 sample startups, experiment library), `explain.js` (plain-language verdicts),
`context.js` (the JSON every AI call is grounded in). State lives in `client/src/lib/venture.jsx` (`useVenture()`).
The Python engine will implement the same contract — see [`docs/features/engine.md`](docs/features/engine.md).

**Backend**

- **LLM router** (`server/src/lib/llm.js`): one interface for Groq, Gemini, OpenAI, OpenRouter, Claude and local Ollama.
  Each task (`fast`, `chat`, `reason`, `json`, `vision`) has an ordered fallback list; providers without a key are
  skipped. It handles streaming, JSON mode with one retry, and image input. Routes can be changed in `.env` (`LLM_ROUTE_CHAT=…`).
- **ML service** (`ml-service/app/main.py`, FastAPI):
  `/parse-csv` · `/categorize` (16 categories + confidence) · `/anomaly` (5 fraud rules + isolation forest, a reason per flag) ·
  `/forecast` · `/risk-score` (300–900, every point explained) · `/summary`. Swagger at http://localhost:8000/docs.
- **API** (`server/`, Express): Supabase JWT check, `/api/ai/*` (chat, stream, structured, vision, providers),
  `/api/ml/*` (proxy), `/api/data/<table>` (CRUD on allowed tables, row-level security enforced), rate limit on AI.
- **Database** (`supabase/schema.sql`): profiles (auto-created on sign-up), accounts, transactions, goals, ai_logs,
  chat_messages, all with row-level security, plus realtime on transactions.
- **Fallbacks**: if the API or ML service is down, parsing, categorising and fraud rules run in the browser
  (`client/src/lib/localml.js`). The import screen shows which engine did each step.

**Demo data**

- `ml-service/scripts/generate_transactions.py` → ~960 Indian-style transactions over 6 months (UPI, salary, EMI,
  SIP, bills) with **10 planted frauds**, plus `*_answers.csv` as the answer key. Our detector catches all 10 with
  no false alarms. Options: `--months`, `--seed`, `--out`.
- `client/public/samples/` → the same statement (used by "Use the sample statement") and a GST restaurant receipt.

---

## Architecture

```
Browser (React, :5173) ──/api + JWT──► Express API (:5000) ──► Supabase (Postgres + Auth, RLS)
        │                                   ├──► ML service (FastAPI, :8000)
        │ sign-in (supabase-js)             └──► LLM providers via router (Groq, Gemini, Claude…)
        └──► Supabase Auth
        └ if API/ML down ─► in-browser fallback (lib/localml.js)
```

The browser never sees a secret key. In development, Vite forwards `/api` to port 5000, so there's no CORS setup.

## Repo map — features plug in, core stays put

```
client/src/
  features/<id>/        ← one folder per screen: index.js (route + menu entry) + pages + components
  features/registry.js  ← finds every features/*/index.js; builds routes, sidebar and titles
  components/ lib/ styles/   ← shared core (UI kit, auth, data store, figures, API client, tokens)
  pages/                ← public pages outside the app: landing, login
server/src/
  features/<id>/        ← index.js exports { id, router, tables } → mounted at /api/<id>
  lib/ routes/ middleware/   ← core: LLM router, prompts, Supabase, ai/ml/data routes, auth
ml-service/app/
  features/<name>.py    ← defines `router` → mounted at /<name>, reached as /api/ml/<name>/...
  main.py               ← core ML endpoints (parse-csv, categorize, anomaly, forecast, risk-score, summary)
supabase/
  schema.sql            ← core tables; migrations/NNN_<feature>.sql for each feature (add-only)
docs/features/          ← one brief per feature (_TEMPLATE.md)
CLAUDE.md               ← rules every Claude session follows
```

Current client features: `overview` · `idea` · `assumptions` · `simulate` · `risks` · `validate` · `assistant` · `reports` · `status` · `design` (`import`, `transactions` and `scan` from the base build are switched off).

## Adding a feature (~30 min to scaffold, no shared file edited)

1. Write `docs/features/<id>.md` from `_TEMPLATE.md` (goal, demo path, API contract, tables).
2. `cp -r client/src/features/_example client/src/features/<id>`, edit its `index.js` (id, path, label, icon, order), delete `disabled`. It appears in the menu.
3. API: `cp -r server/src/features/_example server/src/features/<id>` → routes at `/api/<id>/...`.
4. ML: copy `ml-service/app/features/_example.py` to `<id>.py` → `/api/ml/<id>/...`.
5. Tables: copy `supabase/migrations/_template.sql` to `NNN_<id>.sql`; list the tables in the server feature's `tables`.
6. Before pushing: empty state, useful error message, 1440 / 1100 px, `npm --prefix client run build` passes.

## Team rules

- Branch from `main` (`feat/<id>`), push often, one person (the integrator) merges. Pull before starting anything new.
- Only touch your feature folders. Shared core changes go through the integrator (see `CLAUDE.md`).
- `.env` files are git-ignored. Share keys over DM. The Supabase **secret / service_role key never goes in `client/.env`**.
- No invented numbers in the UI or the pitch. Data is either real or labelled sample.

## Known gaps

- The AI buyer panel is switched off until its audience profiles have sourced figures; the sample panel works.
- Benchmark packs cover the three sample business types; other ideas get AI estimates, labelled as guesses.

- Dashboard timeline, cash flow and accounts panel still show sample data.
- "Forgot password" only shows a message.
- Demo-mode data stays in one browser and doesn't move to Supabase.
- The receipt scanner reads images only (screenshot a PDF page).
- The mobile layout works but hasn't been polished below 400 px.
