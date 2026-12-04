-- ═══════════════════════════════════════════════════════════
--  ventures_rls.sql: checks 001_ventures.sql (structure, constraints, RLS for every operation).
--
--  NON-DESTRUCTIVE: everything runs inside one transaction that is ROLLED BACK at the end.
--  Two throwaway users (fixed UUIDs below) are created and removed with it; no existing row is read or changed
--  except through those users' own RLS view.
--
--  Run:
--    local plain Postgres  → supabase/tests/run-local.sh
--    a Supabase TEST project → psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/ventures_rls.sql
--                             (or paste into the SQL Editor). Use a dev/test project, not production.
--  A failing check raises an exception that starts with FAIL and aborts the run. The last line printed is
--  "ventures_rls: all checks passed" only when every check passed.
-- ═══════════════════════════════════════════════════════════

begin;

-- ── 1. structure and constraints (as the table owner) ──
do $$
declare
  cols text;
  pk text;
begin
  if to_regclass('public.ventures') is null then raise exception 'FAIL: public.ventures does not exist. Run 001_ventures.sql.'; end if;

  select string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' order by column_name) into cols
  from information_schema.columns where table_schema = 'public' and table_name = 'ventures';
  if cols <> 'created_at:timestamp with time zone:YES,data:jsonb:NO,id:text:NO,name:text:YES,updated_at:timestamp with time zone:YES,user_id:uuid:NO'
    then raise exception 'FAIL: unexpected columns: %', cols; end if;

  select string_agg(a.attname, ',' order by k.ord) into pk
  from pg_constraint c
  cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = 'public.ventures'::regclass and c.contype = 'p';
  if pk is distinct from 'user_id,id' then raise exception 'FAIL: primary key is %, expected (user_id, id)', pk; end if;

  if not exists (select 1 from pg_constraint where conrelid = 'public.ventures'::regclass and contype = 'f'
                 and confrelid = 'auth.users'::regclass and confdeltype = 'c')
    then raise exception 'FAIL: no foreign key to auth.users with ON DELETE CASCADE'; end if;

  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'ventures' and indexname = 'ventures_user')
    then raise exception 'FAIL: index ventures_user missing'; end if;

  if (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'ventures' and column_name = 'created_at') <> 'now()'
     or (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'ventures' and column_name = 'updated_at') <> 'now()'
     or (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'ventures' and column_name = 'data') <> '''{}''::jsonb'
    then raise exception 'FAIL: column defaults changed'; end if;

  if not (select relrowsecurity from pg_class where oid = 'public.ventures'::regclass) then raise exception 'FAIL: RLS is not enabled'; end if;

  if not exists (select 1 from pg_policy where polrelid = 'public.ventures'::regclass and polcmd = '*'
                 and pg_get_expr(polqual, polrelid) ilike '%auth.uid()%user_id%'
                 and pg_get_expr(polwithcheck, polrelid) ilike '%auth.uid()%user_id%')
    then raise exception 'FAIL: no policy covering every command with auth.uid() = user_id in USING and WITH CHECK'; end if;

  raise notice 'PASS 1  structure: columns, PK (user_id, id), FK cascade, index, defaults, RLS on, own-rows policy';
end $$;

-- two throwaway users (the profiles trigger from 000_core.sql fires too)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'rls-test-a@example.invalid'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'rls-test-b@example.invalid');

-- ── as user A ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}', true);

insert into public.ventures (id, user_id, name, data)
values ('kitchen-test1', 'aaaaaaaa-0000-4000-8000-00000000000a', 'A kitchen', '{"name":"A kitchen","city":"Chennai"}'),
       ('shared-id',     'aaaaaaaa-0000-4000-8000-00000000000a', 'A shared', '{}');
do $$ begin raise notice 'PASS 2  INSERT: user A creates two of their own ventures'; end $$;

do $$ begin
  insert into public.ventures (id, user_id, name) values ('forged', 'bbbbbbbb-0000-4000-8000-00000000000b', 'forged');
  raise exception 'FAIL: user A inserted a row owned by user B';
exception when insufficient_privilege then raise notice 'PASS 3  INSERT: user A cannot create a row for user B (42501)';
end $$;

do $$ begin
  insert into public.ventures (user_id, name) values ('aaaaaaaa-0000-4000-8000-00000000000a', 'no id');
  raise exception 'FAIL: a venture without an id was accepted';
exception when not_null_violation then raise notice 'PASS 4  invalid input: id is required (23502)';
end $$;

do $$ begin
  insert into public.ventures (id, user_id, data) values ('null-data', 'aaaaaaaa-0000-4000-8000-00000000000a', null);
  raise exception 'FAIL: data = null was accepted';
exception when not_null_violation then raise notice 'PASS 5  invalid input: data cannot be null (23502)';
end $$;

do $$ begin
  insert into public.ventures (id, user_id) values ('kitchen-test1', 'aaaaaaaa-0000-4000-8000-00000000000a');
  raise exception 'FAIL: duplicate id for the same user was accepted';
exception when unique_violation then raise notice 'PASS 6  invalid input: the same id twice for one user is refused (23505)';
end $$;

-- ── as user B ──
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}', true);

insert into public.ventures (id, user_id, name) values ('shared-id', 'bbbbbbbb-0000-4000-8000-00000000000b', 'B shared');
do $$ begin raise notice 'PASS 7  INSERT: user B can use the same client id as user A (key is user_id + id)'; end $$;

do $$ declare n int; begin
  select count(*) into n from public.ventures;
  if n <> 1 then raise exception 'FAIL: user B sees % rows, expected 1', n; end if;
  if exists (select 1 from public.ventures where user_id <> auth.uid()) then raise exception 'FAIL: user B sees another user''s row'; end if;
  raise notice 'PASS 8  SELECT: user B sees only their own row';
end $$;

do $$ declare n int; begin
  update public.ventures set name = 'hijacked' where id = 'kitchen-test1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user B updated % of user A''s rows', n; end if;
  delete from public.ventures where id = 'kitchen-test1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user B deleted % of user A''s rows', n; end if;
  raise notice 'PASS 9  UPDATE/DELETE: user B cannot change or delete user A''s venture (0 rows)';
end $$;

do $$ declare n int; begin
  update public.ventures set name = 'x' where id = 'does-not-exist';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: update of a missing venture touched % rows', n; end if;
  raise notice 'PASS 10 missing record: updating an id that does not exist touches 0 rows';
end $$;

-- ── back to user A: a new JWT for the same user (as after a new sign-in) ──
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$ declare n int; nm text; begin
  select count(*) into n from public.ventures;
  if n <> 2 then raise exception 'FAIL: user A sees % rows, expected 2', n; end if;
  select name into nm from public.ventures where id = 'kitchen-test1';
  if nm <> 'A kitchen' then raise exception 'FAIL: user A''s venture was changed by user B (name = %)', nm; end if;
  raise notice 'PASS 11 SELECT: user A still sees exactly their 2 ventures, untouched by user B';
end $$;

do $$ declare n int; begin
  update public.ventures set name = 'A kitchen v2', data = data || '{"city":"Madurai"}', updated_at = now()
  where id = 'kitchen-test1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: user A updated % rows of their own, expected 1', n; end if;
  if (select data->>'city' from public.ventures where id = 'kitchen-test1') <> 'Madurai' then raise exception 'FAIL: update not stored'; end if;
  raise notice 'PASS 12 UPDATE: user A updates their own venture';
end $$;

do $$ begin
  update public.ventures set user_id = 'bbbbbbbb-0000-4000-8000-00000000000b' where id = 'kitchen-test1';
  raise exception 'FAIL: user A moved a venture to user B';
exception when insufficient_privilege then raise notice 'PASS 13 UPDATE: user A cannot hand a venture to user B (WITH CHECK, 42501)';
end $$;

do $$ declare n int; begin
  delete from public.ventures where id = 'shared-id';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: user A deleted % rows, expected exactly their own 1', n; end if;
  raise notice 'PASS 14 DELETE: user A deletes only their own "shared-id" (user B''s row with the same id stays)';
end $$;

-- ── anonymous (no JWT) ──
set local role anon;
select set_config('request.jwt.claims', '', true);

do $$ declare n int; begin
  select count(*) into n from public.ventures;
  if n <> 0 then raise exception 'FAIL: anon sees % rows', n; end if;
  raise notice 'PASS 15 SELECT: an anonymous caller sees no ventures';
end $$;

do $$ begin
  insert into public.ventures (id, user_id, name) values ('anon', 'aaaaaaaa-0000-4000-8000-00000000000a', 'anon');
  raise exception 'FAIL: anon inserted a venture';
exception when insufficient_privilege then raise notice 'PASS 16 INSERT: an anonymous caller cannot create ventures (42501)';
end $$;

-- ── owner again: B's row survived A's delete; deleting a user removes their ventures ──
reset role;
do $$ begin
  if not exists (select 1 from public.ventures where id = 'shared-id' and user_id = 'bbbbbbbb-0000-4000-8000-00000000000b')
    then raise exception 'FAIL: user B''s "shared-id" was deleted by user A'; end if;
  delete from auth.users where id = 'bbbbbbbb-0000-4000-8000-00000000000b';
  if exists (select 1 from public.ventures where user_id = 'bbbbbbbb-0000-4000-8000-00000000000b')
    then raise exception 'FAIL: deleting a user left their ventures behind'; end if;
  raise notice 'PASS 17 cascade: deleting a user removes their ventures';
end $$;

select 'ventures_rls: all checks passed' as result;
rollback;
