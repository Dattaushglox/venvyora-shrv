# ✦ Venvyora — Team Midnight Syntax

**AI-powered startup validation and market simulation** (FinTech & Business Innovation track, PS3).
A founder describes an idea; the AI drafts an assumption sheet where every number is a range with a source;
a deterministic engine runs 2,000 simulated futures over 36 months; the app shows survival, break-even,
best / realistic / worst cases, what kills the business, shocks, capacity bottlenecks and the best price × marketing plan;
cheap experiments turn guesses into facts and raise the **Evidence Score**. Web app first; Electron and mobile later if time allows.

**Rule:** the AI drafts, researches and explains. It never produces a number that skips the assumption sheet.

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
2. Fill in the two `.env` files (see `SETUP_AND_DEPLOY.md`). You can skip this: with no keys the app runs in **demo mode**.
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
| Landing | `/` | "Test the idea, *before the money.*" Live mini-app, scroll story (Describe → Source → Stress → Validate), feature bento | ✅ |
| Login | `/login` | Username + password; the left panel streams simulated futures | ✅ demo accounts |
| Overview | `/app` | Survival %, cash fan chart, three futures, Evidence Score + what to test next, break-even, bottleneck, what kills you | ✅ |
| New idea | `/app/new` | Describe the idea → AI drafts every assumption as a range (falls back to the closest sample) · or open a sample startup | ✅ (sample fallback) |
| Assumptions | `/app/assumptions` | Editable low / likely / high, source (You · AI guess · Benchmark · Tested · Sample), how much each drives the outcome | ✅ |
| Simulator | `/app/simulate` | Price, marketing and capital sliders; stress lab (5 shocks); cash range, survival curve, three futures; decision map; recommendations | ✅ |
| What kills you | `/app/risks` | Tornado (sensitivity), shocks one at a time, capacity bottlenecks, AI pre-mortem | ✅ (pre-mortem from figures) |
| Validation | `/app/validate` | Riskiest × least-proven assumptions → cheap experiments → record result → range narrows, survival and Evidence Score update | ✅ |
| Advisor | `/app/assistant` | Streaming chat grounded in the idea + simulation; "grill me like an investor" | needs one LLM key |
| Investor report | `/app/reports` | One-page A4 memo + **Download PDF**; optional AI-written summary | ✅ |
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

Current client features: `overview` · `assistant` · `transactions` · `import` · `scan` · `reports` · `status` · `design`.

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

- Dashboard timeline, cash flow and accounts panel still show sample data.
- "Forgot password" only shows a message.
- Demo-mode data stays in one browser and doesn't move to Supabase.
- The receipt scanner reads images only (screenshot a PDF page).
- The mobile layout works but hasn't been polished below 400 px.
