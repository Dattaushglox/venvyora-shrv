# Venvyora

**Test-drive a startup before spending a rupee.** Team Midnight Syntax, FinTech & Business Innovation track (PS3).

Venvyora helps first-time Indian founders check an idea before launch. An AI council researches the idea, and thousands
of simulated futures show the odds of survival. Stress tests show what breaks first. Real experiments update the odds,
and an AI investment committee writes the verdict.

The AI explains; every number comes from deterministic, tested code. Each assumption is a range with a visible source
(Evidence, Your input, Benchmark or AI guess).

Full product and build plan: [`docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf`](docs/Venvyora_PS3_Product_and_Build_Plan_v2.pdf)

## Features

- **Idea intake:** describe the idea, and the AI drafts an assumption sheet from benchmark packs.
- **AI Council:** four analyst agents find the riskiest assumption, the customers, the competitors and pricing attacks.
- **Assumption sheet:** low / likely / high for every driver, with a source tag and a cost breakdown.
- **Simulation:** Monte Carlo over 36 months, showing survival, cash and revenue fan charts, best / realistic / worst cases, burn and break-even.
- **Why it would fail:** each failed future is labelled as out of cash, no demand or outcompeted.
- **Stress lab:** shocks, Downturn / Base / Boom scenarios, a tornado chart and bottlenecks.
- **Strategies:** pricing and marketing strategies compared on the same seeds, with one recommended.
- **Validate:** log real experiments. A Bayesian update narrows the forecast and raises the Evidence Score.
- **Investment memo:** a PDF verdict (Invest / Test first / Pass) that can never be better than what the simulation backs.

## Tech stack

React + Vite · Express · FastAPI · Supabase (Postgres, Auth, RLS) · LLM router (Claude, Gemini, Groq)

```
Browser (React, :5173) ──► Express API (:5000) ──► Supabase
                                  ├──► ML service (FastAPI, :8000)
                                  └──► LLM providers
```

## Run it

**Windows:** double-click `start-all.bat`, or:

1. Run `setup.bat` once.
2. Fill in `client/.env` and `server/.env` (see [`SETUP_AND_DEPLOY.md`](SETUP_AND_DEPLOY.md)). With no keys, the app runs in demo mode.
3. Run `npm run dev`.
4. Open http://localhost:5173 and sign in with `demo` / `demo123`.

**Mac/Linux:**

1. Run `npm run setup`.
2. Create `ml-service/.venv` and run `pip install -r requirements.txt`.
3. Run `npm run dev:noml` and `npm run dev:ml:unix`.

## Project structure

```
client/src/features/<id>/   one folder per screen (auto-routed)
server/src/features/<id>/   API routes at /api/<id>
ml-service/app/features/    ML routes at /api/ml/<name>
supabase/                   schema and migrations
docs/features/              one brief per feature
```

## Docs

- [`DESIGN.md`](DESIGN.md): design system
- [`SETUP_AND_DEPLOY.md`](SETUP_AND_DEPLOY.md): keys, Supabase, deployment
- [`CLAUDE.md`](CLAUDE.md): team and contribution rules
