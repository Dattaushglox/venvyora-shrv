# CLAUDE.md — rules for every Claude session on Venvyora

You are one of three Claude sessions building this app in parallel for team Midnight Syntax.
Other sessions are editing other features **right now**. Follow these rules so merges stay clean.

## 1. Stay inside your feature

You own exactly the folders named in your brief (`docs/features/<feature>.md`):

| Layer | Your folder | Becomes |
|---|---|---|
| UI | `client/src/features/<id>/` (index.js + pages + components) | route `/app/<path>` + sidebar item, automatically |
| API | `server/src/features/<id>/` (index.js exporting `{ id, router, tables }`) | `/api/<id>/...`, automatically |
| ML | `ml-service/app/features/<id>.py` (defines `router`) | `/api/ml/<id>/...`, automatically |
| DB | `supabase/migrations/NNN_<id>.sql` | run by the integrator |
| Brief | `docs/features/<id>.md` | the contract |

Start a feature by copying the templates: `client/src/features/_example`, `server/src/features/_example`,
`ml-service/app/features/_example.py`, `supabase/migrations/_template.sql`.

**Do not edit shared core** — `client/src/components/`, `client/src/lib/`, `client/src/styles/`, `client/src/App.jsx`,
`server/src/lib/`, `server/src/routes/`, `server/src/index.js`, `ml-service/app/main.py`, `supabase/schema.sql`.
If you truly need a core change, stop and write it up in your PR description for the integrator. Do not refactor,
rename or "clean up" anything outside your folders.

## 2. Use what exists — don't rebuild it

- UI components: `@/components/ui/index.jsx` (Card, InkCard, CardHead, Button, Circle, Badge, Input, Progress, Stat, Segmented, Avatars, Empty, PageHeader).
- Venture + simulation: `useVenture()` from `@/lib/venture.jsx` → `{ venture, results, update }`. Engine in `@/lib/sim/` (`analyse`, `monteCarlo`, `scenarios`, `sensitivity`, `decisionMap`). Charts in `@/components/venture/charts.jsx`. New-feature data (strategies, scenarios, burn, failures, verdict, Van Westendorp, council) only via `@/lib/sim/next.js` — contract in `docs/features/next.md`.
- Data: any table via `api('/data/<table>')` from `@/lib/api.js`.
- **The AI never produces a number that skips the assumption sheet.** Ground every AI call in `aiContext(venture, results)` from `@/lib/sim/context.js`.
- Figures and money: `lakh()`, `pct()`, `fmtValue()` from `@/lib/venture.jsx`.
- AI (server): `complete()`, `completeJSON()`, `stream()` from `server/src/lib/llm.js` — never call a provider SDK directly. Put prompts in your feature folder.
- AI (client): `api('/ai/structured', …)`, `streamChat()`.
- Auth (server): `requireAuth` / `optionalAuth` from `server/src/middleware/auth.js` → `req.user`, `req.db`.

## 3. Design rules (full version in DESIGN.md)

- Tokens only (`bg-ink`, `text-ink-3`, `border-rule`, `text-up`…). **No raw hex, no new colours, no gradients, no emoji.**
- Black is the only accent. Green = money in / good, amber = review, red = wrong. Nothing else is coloured.
- At most one `InkCard` (black hero card) per screen.
- Every number: `num` class, Indian grouping via `inr()`, a unit. Never invent a number — data or labelled sample.
- Copy: short, plain, specific. Errors say what to do next.
- Every screen has an empty state and works (or says clearly what key/service it needs) when the API or ML is down.

## 4. Contracts first

Build in this order: endpoint that matches the brief's example JSON → UI on that example as mock data → connect the
real endpoint → test the acceptance criteria. If you must change a contract, update `docs/features/<id>.md` in the same PR.

## 5. Before every commit

1. `npm --prefix client run build` passes.
2. Open your screen and click through the demo path in the brief.
3. Commit small, on your branch `feat/<id>`, message `feat(<id>): what changed`.
4. Never commit `.env`, keys, `node_modules`, `.venv`, or generated data over 1 MB.

## 6. Ports and commands

web 5173 · api 5000 · ml 8000. `start-all.bat` (Windows) or `npm run dev` starts all three.
Health: `/api/health` lists loaded server features; `http://localhost:8000/health` lists ML features;
in the app, Settings → System status.
