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

## Running and verifying (ventures: `001_ventures.sql`)

1. **Pick the project.** Supabase → the dev/test project first (Project Settings → General shows its ref; it must match
   the ref in `SUPABASE_URL` in `server/.env` and `VITE_SUPABASE_URL` in `client/.env`).
2. **Check what is already there** (SQL Editor): `select to_regclass('public.profiles'), to_regclass('public.ventures');`
   `null` means not created yet. Both files are re-runnable and add-only, so running them again is safe; they never drop data.
3. **Run in order**: paste `000_core.sql` (skip if `schema.sql` was already pasted; re-running is harmless), then `001_ventures.sql`.
   With the CLI instead: `supabase link --project-ref <ref>` then `supabase db push` (applies only the files not yet in its history).
4. **Verify**: paste `../tests/ventures_rls.sql` into the SQL Editor (or `psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/ventures_rls.sql`).
   It runs in a transaction that is rolled back, with two throwaway users, and ends with `ventures_rls: all checks passed`.
5. **In the app**: sign in, edit an idea, reload, sign out and in again. The idea must still be there, and no
   "saved in this browser only" notice should appear.

Without Supabase, `bash supabase/tests/run-local.sh` applies every migration twice to a throwaway local PostgreSQL
database (with `tests/_shim_vanilla_postgres.sql` standing in for Supabase's `auth.uid()` and roles) and runs the same checks.
