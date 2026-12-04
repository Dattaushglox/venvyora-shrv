# Migrations

`../schema.sql` is the core (profiles, accounts, transactions, goals, ai_logs, chat_messages). Run it first.
Each feature adds its tables here as `NNN_<feature>.sql`, then the integrator runs them in number order
in the Supabase SQL editor (dev project first, then demo).

Rules (so merges never break someone else's feature):
- **Add only.** New tables and new columns. Never rename or drop.
- **Make it re-runnable:** `create table if not exists`, `add column if not exists`, `drop policy if exists` before `create policy`.
- **Every user-owned table gets RLS** — copy the block from `_template.sql`.
- Pick the next free number; tell the integrator in your PR.
