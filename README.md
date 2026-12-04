# ✦ Venvyora — Team Midnight Syntax

A personal-finance app built as our FinTech / Business Innovation hackathon base. It reads bank statements,
puts every rupee in a category, flags suspicious transactions with a plain reason, scans receipts, answers
questions from the user's real data and exports a PDF report. Everything that doesn't depend on the problem
statement is built and tested; on PS day we only add PS-specific features.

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
| Landing | `/` | Dark editorial page: hero with a live mini-app, scroll story, feature bento, build facts, closing CTA | ✅ |
| Login | `/login` | Username + password, sign in / create account, live greeting, password blur, strength meter, caps-lock warning | ✅ demo accounts |
| Overview | `/app` | Dashboard from the reference design: scheduled payments, cash flow, AI analyst card, statements, accounts | ✅ (partly sample data) |
| Import | `/app/import` | CSV → parse → categorise → AI fixes unclear rows → anomaly check → save, shown live step by step | ✅ (AI step skipped) |
| Transactions | `/app/transactions` | Filters, search, flag reasons, "unsure" tags, CSV export | ✅ |
| Scan receipt | `/app/scan` | Photo → vendor, date, GSTIN, tax, line items → edit → save | needs `GEMINI_API_KEY` |
| Assistant | `/app/assistant` | Streaming chat that answers from the imported figures | needs one LLM key |
| Reports | `/app/reports` | A4 report + **Download PDF** (print → Save as PDF); optional AI-written summary | ✅ |
| System status | `/app/settings` | Live check of frontend, API, DB, LLMs, ML, data + test prompt | — |
| Design system | `/app/design` | Live token and component reference | ✅ |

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
