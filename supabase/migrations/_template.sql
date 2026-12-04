-- NNN_<feature>.sql — copy, rename, edit. Re-runnable and add-only.
create table if not exists public.example_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  amount numeric,
  metadata jsonb default '{}',
  created_at timestamptz default now()
);
create index if not exists example_items_user on public.example_items (user_id, created_at desc);

alter table public.example_items enable row level security;
drop policy if exists "own rows" on public.example_items;
create policy "own rows" on public.example_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- then add 'example_items' to `tables: [...]` in server/src/features/<feature>/index.js
