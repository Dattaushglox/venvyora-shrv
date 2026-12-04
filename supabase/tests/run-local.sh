#!/usr/bin/env bash
# Applies the migrations to a THROWAWAY local PostgreSQL database and runs the RLS tests.
# This checks the SQL and the policies; it is not a Supabase project (no PostgREST, no GoTrue).
#   bash supabase/tests/run-local.sh            (needs psql and a local server; PG* env vars are honoured)
# The database below is created fresh and dropped at the end. Nothing else is touched.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=venvyora_migration_test
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$DB")

dropdb --if-exists "$DB"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT

"${PSQL[@]}" -f tests/_shim_vanilla_postgres.sql
for pass in 1 2; do # twice: every migration must be re-runnable
  for f in migrations/[0-9]*_*.sql; do "${PSQL[@]}" -f "$f"; done
  echo "migrations applied (pass $pass)"
done
"${PSQL[@]}" -f tests/ventures_rls.sql
