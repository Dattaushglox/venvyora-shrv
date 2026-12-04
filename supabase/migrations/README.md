# Migrations

`000_core.sql` is the core (profiles, accounts, transactions, goals, ai_logs, chat_messages). It runs first.
It is the same SQL as `../schema.sql`, which stays for pasting into the SQL Editor; change both together.
Each feature adds its tables here as `NNN_<feature>.sql` (001 upwards), then the integrator runs them in number order
in the Supabase SQL editor (dev project first, then demo).

With the Supabase CLI or the GitHub integration, files named `<digits>_<name>.sql` are applied in order on merge to
the production branch (`main`); `_template.sql` does not match that pattern and is skipped. `../seed.sql` is demo data
for preview branches and local resets only.

Rules (so merges never break someone else's feature):
- **Add only.** New tables and new columns. Never rename or drop.
- **Make it re-runnable:** `create table if not exists`, `add column if not exists`, `drop policy if exists` before `create policy`.
- **Every user-owned table gets RLS** — copy the block from `_template.sql`.
- Pick the next free number; tell the integrator in your PR.
