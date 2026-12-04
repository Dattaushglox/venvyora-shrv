# Wiring status: baseline audit

Branch `feat/wiring`, created from `integrator` at `c5035c4`. Audit run on 5 Dec 2026 on Windows 11, Node 24.12, Python 3.14.5.
This is a record of what works today. Nothing in the features was fixed in this pass.

## Environment during the audit

| Item | State |
|---|---|
| `server/.env`, `client/.env` | Not present: **demo mode** (no Supabase, logins and ideas in the browser) and **no AI provider key** |
| Web | Vite on http://localhost:5173 (`HashRouter`, so screens are at `/#/app/...`) |
| API | Express on :5000. Loaded server features: `model` only |
| ML | **Port 8000 was already taken** by an unrelated local Python service (`uvicorn service:app`, reports `fs-gbm-20261111-1442`). Venvyora's ML ran on **:8001** and the ML proxy was checked through a second API on :5001 with `ML_SERVICE_URL=http://localhost:8001`. The API on :5000 still points at :8000, so the System status screen's ML check talks to the other service (see below). |

## Tests and build

| Command | Result |
|---|---|
| `npm --prefix server test` | 137 / 137 pass |
| `npm --prefix client run test:model-api` | 10 / 10 pass |
| `npm --prefix client run test:engine` | 123 / 123 pass |
| `npm run build` | Passes (one warning: a chunk over 500 kB, suggests code splitting) |
| Dependency install | root, client and server: 0 vulnerabilities. `ml-service/.venv` created and `requirements.txt` installed |

## Setup fix made in this pass

- **ML service returned 500 on every request.** `fastapi` 0.165.1 requires `opentelemetry-api>=1.44`, and pip installed 1.46.0, whose `get_logger()` signature FastAPI's built-in telemetry does not match (`TypeError: get_logger() takes 1 positional argument...`). Pinned `opentelemetry-api>=1.44,<1.46` in `ml-service/requirements.txt` (1.45.3 installed); `/health` then returned `{"ok":true,"service":"ml"}`.

## Screens

How each row was checked: every routed screen was opened in headless Chrome as the demo user, with the engine flag off (v1) and on (v2). The check recorded uncaught exceptions, console errors and `/api` calls. Each screen's AI button was then clicked and the response and resulting text recorded. Endpoints were also called directly with the server's fixture request (`server/src/features/model/fixtures/chennai-cloud-kitchen.json`).

"Works" means it renders with no exceptions or console errors and every call it makes returns 2xx, or fails in a handled way with a message on screen. No screen was checked by a person in a real browser, and nothing was checked with an AI key or Supabase.

| Screen | Route | Uses (verified in code) | Result | Reason |
|---|---|---|---|---|
| Landing | `/#/` | `pages/landing/Landing.jsx`; in-browser engine for the hero demo | works | Renders; sample survival figures shown |
| Login | `/#/login` | `lib/auth.jsx` (demo accounts in localStorage when Supabase env is empty) | works | Renders the demo account `demo / demo123`; demo session accepted by the app shell |
| Overview | `/#/app` | `useVenture()` (`lib/venture.jsx`), `lib/sim/next.js`, `lib/sim/explain.js`, `lib/sim/templates.js`; no API | works | No errors on v1 or v2. Sample kitchen shows 69% survival on v1 and 75% on v2 (expected: different engines) |
| New idea | `/#/app/new` | `POST /api/model/build` (`features/model-api/api.js` `buildModel`), `lib/sim/templates.js` | works, with a labelling bug | "Draft the assumptions" calls `/api/model/build` → 200 (server `mode: fallback` without a key) and opens the sheet. **Bug:** `merge()` in `idea/NewIdea.jsx` labels every returned value that is not `benchmark` as `ai`, so the server's `source: 'sample'` figures show as **11 AI guesses although no AI ran**. Also `guessTemplate()` (`lib/sim/templates.js`) classed "millet bowls ... Swiggy and Zomato" as D2C, not a kitchen (no keyword match) |
| Assumptions | `/#/app/assumptions` | `useVenture()`, `lib/sim/templates.js`; no API | works | Renders the sheet; no errors |
| Simulator | `/#/app/simulate` | `lib/sim/engine.js` (facade; v1 or v2 by flag), `lib/sim/explain.js`, `aiContext`, `decide` (imported) | works | No errors on v1 or v2; no API call on load |
| What kills you | `/#/app/risks` | `lib/sim/engine.js`, `lib/sim/next.js`, `POST /api/ai/structured` (pre-mortem) | works (AI part needs a key) | Tornado renders. "Write the pre-mortem" → `/api/ai/structured` **500** (no LLM key); the screen falls back to a pre-mortem written from the figures and says "AI not available" |
| Strategies | `/#/app/strategies` | `lib/sim/next.js`; no API | works | Six strategies render on v1 and v2; no errors |
| AI Council | `/#/app/council` | `POST /api/model/decide` on load, `POST /api/model/predict` on "Convene with AI", `lib/sim/engine.js`, `lib/sim/next.js` | works (AI part needs a key) | `/decide` 200 on load; "Convene with AI" → `/predict` 200; screen shows "AI not available — showing the council written from the simulation figures" plus the engine verdict. Note: `/predict` reports "Council unavailable" without a key, while `/council` alone returns a non-AI fallback; the two routes disagree |
| Customer panel | `/#/app/panel` | `lib/sim/next.js` (sample Van Westendorp panel), `POST /api/model/panel` (`AiPanel.jsx`) | works (AI panel skipped by design) | Sample panel renders. "Run the AI panel" → `/api/model/panel` 200 with `status: skipped`: audience profiles in `server/src/features/model/audiences/` have no sourced values yet, and the screen says so |
| Validation | `/#/app/validate` | `useVenture()`, `lib/sim/templates.js`, `lib/sim/explain.js`, `POST /api/model/experiments` | works | "Ask the AI for test ideas" → `/api/model/experiments` 200 (non-AI fallback) and shows 3 test ideas |
| Investor report | `/#/app/reports` | `POST /api/model/decide` (twice on load), `POST /api/ai/structured` ("Rewrite with AI"), `lib/sim/next.js`, `lib/sim/explain.js`, `aiContext`, `lib/auth.jsx` | works (AI part needs a key) | Memo and decision section render. "Rewrite with AI" → `/api/ai/structured` **500** (no key); screen keeps the figure-based memo and says "AI not available". `/decide` fires twice on load in dev (React `StrictMode` runs effects twice; not in a production build) |
| System status | `/#/app/settings` | `GET /api/health`, `GET /api/ai/providers`, `GET /api/ml/health`, `POST /api/ai/chat` (test prompt), `lib/supabase.js` | works, but ML row misleading here | All three GETs 200 (each twice in dev, from `StrictMode`). On this machine `/api/ml/health` answers from the **unrelated service on :8000**, so ML shows OK without Venvyora's ML. The check tests reachability, not that it is the right service. Shows demo mode and "no keys" correctly |
| Design system | `/#/app/design` | static; no API | works | Renders tokens and components |
| Advisor | `assistant` | `streamChat` (`lib/api.js`), `aiContext` | not tested | `disabled: true` in `features/assistant/index.js` ("replaced by the AI Council"): not routed |
| Import | `import` | `POST /api/ml/upload/parse-csv`, `/api/ml/categorize`, `/api/ml/anomaly`, `/api/ai/structured`, `lib/localml.js` | not tested (screen) | `disabled: true` (finance-tracker screen). Its ML endpoints were checked through the API on :5001: upload and parse 200, categorize and anomaly reachable (422/400 only for my incomplete test bodies). **Bug found:** `/parse-csv` reads ISO dates day-first (`dayfirst=True`, `ml-service/app/main.py:257`), so `2026-12-01` became `2026-01-12` |
| Scan receipt | `scan` | `POST /api/ai/vision`, `lib/localml.js` | not tested | `disabled: true`; needs an image-capable AI key |
| Transactions | `transactions` | `lib/store.jsx`, `lib/insights.js` | not tested | `disabled: true` (finance-tracker screen) |

## API routes checked directly (no AI key, demo mode)

| Route | Status | Note |
|---|---|---|
| `GET /api/health` | 200 | `supabase: false`, `llm: []`, `features: ["model"]` |
| `GET /api/ai/providers` | 200 | Every provider disabled |
| `POST /api/ai/structured`, `POST /api/ai/chat` | 500 | "No LLM provider configured — add at least one API key to server/.env" |
| `GET /api/data/ventures` | 503 | "Supabase not configured (demo mode)"; the app keeps ideas in localStorage instead |
| `GET /api/model/meta` | 200 | |
| `POST /api/model/build` | 200 | `mode: fallback`, figures from the template sample |
| `POST /api/model/council` | 200 | Non-AI fallback for each analyst |
| `POST /api/model/panel` | 200 | `status: skipped` (no sourced audiences) |
| `POST /api/model/experiments` | 200 | Non-AI fallback |
| `POST /api/model/committee` | 200 | Built from the figures; says no AI provider is set up |
| `POST /api/model/confidence`, `/decide` | 200 | |
| `POST /api/model/predict` | 200 | Council and committee "unavailable" in `notes` |
| `GET /api/ml/health` (via :5001 → :8001) | 200 | `{"ok":true,"service":"ml","features":[]}` |
| `POST /api/ml/upload/parse-csv` (via :5001) | 200 | Day-first date bug above |

## Still untested

- Anything with an **AI provider key** (Vertex, Gemini, Groq, ...): real council, committee, panel interviews, memo rewrite, pre-mortem, chat, receipt vision.
- Anything with **Supabase**: real logins, saving ideas to `public.ventures` (migration `001_ventures.sql` not yet run on any project), `/api/data/*`.
- The **ML service on its default port 8000** with the API's default `ML_SERVICE_URL` (blocked on this machine by the other service).
- The four **disabled screens** (Advisor, Import, Scan receipt, Transactions) in the browser.
- **Manual click-through by a person** in a visible browser, keyboard and screen-reader use, mobile widths.
- Electron (`npm run electron`) and the deployed build.
