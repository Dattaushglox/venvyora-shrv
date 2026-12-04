-- 001_ventures.sql — the founder's ideas ("ventures"), one row each. Re-runnable and add-only.
-- The client keeps the whole venture object in `data` (same shape as lib/venture.jsx);
-- `name` is copied out so the table is readable in the Supabase dashboard.
-- Ids are made by the client (e.g. "kitchen-lx3k2"), so the key is (user_id, id).
create table if not exists public.ventures (
  id text not null,
  user_id uuid not null references auth.users on delete cascade,
  name text,
  data jsonb not null default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  primary key (user_id, id)
);
create index if not exists ventures_user on public.ventures (user_id, updated_at desc);

alter table public.ventures enable row level security;
drop policy if exists "own rows" on public.ventures;
create policy "own rows" on public.ventures for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
