-- ═══════════════════════════════════════════════════════════
--  Local-only shim: makes a plain PostgreSQL database look enough like Supabase
--  for the migrations and RLS tests to run. NEVER run this on a Supabase project:
--  Supabase already has all of it.
--  Used by run-local.sh on a throwaway database.
-- ═══════════════════════════════════════════════════════════

-- Supabase's API roles (cluster-wide; created only if missing, never dropped here)
do $$ begin create role anon nologin;          exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

-- auth schema: the columns our migrations and seed touch
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now()
);

-- Same definition Supabase uses: the user id is the JWT's "sub" claim
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(
    coalesce(current_setting('request.jwt.claim.sub', true),
             (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')),
    '')::uuid
$$;

-- Supabase grants table access to the API roles and relies on RLS to filter rows
grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- 000_core.sql adds transactions to the realtime publication
do $$ begin create publication supabase_realtime; exception when duplicate_object then null; end $$;
