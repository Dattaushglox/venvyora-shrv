-- ═══════════════════════════════════════════════════════════
--  VENVYORA — Supabase schema (paste into Supabase → SQL Editor → Run)
--  Generic fintech core: profiles, accounts, transactions, goals, ai_logs.
--  Every user-owned table has RLS: users only see their own rows.
--  Add PS-specific tables tomorrow by copying the "transactions" pattern.
--  Mirrored as migrations/000_core.sql (for the Supabase CLI / GitHub integration). Change both together.
-- ═══════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ── profiles (auto-created on signup) ──
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  avatar_url text,
  role text default 'user' check (role in ('user', 'admin')),
  monthly_income numeric,
  created_at timestamptz default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── accounts ──
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  type text default 'bank' check (type in ('bank', 'card', 'wallet', 'investment', 'loan')),
  balance numeric default 0,
  currency text default 'INR',
  created_at timestamptz default now()
);

-- ── transactions ──
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  account_id uuid references public.accounts on delete set null,
  date date not null default current_date,
  merchant text,
  description text,
  category text,
  amount numeric not null,               -- +credit / -debit
  status text default 'cleared' check (status in ('cleared', 'pending', 'flagged')),
  anomaly_score numeric,                 -- filled by ML service
  ai_category_confidence numeric,        -- filled by LLM categoriser
  metadata jsonb default '{}',
  created_at timestamptz default now()
);
create index if not exists transactions_user_date on public.transactions (user_id, date desc);
-- added for statement import (safe to re-run)
alter table public.transactions add column if not exists txn_time time;
alter table public.transactions add column if not exists payee text;
alter table public.transactions add column if not exists flag_reasons text[];

-- ── goals ──
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  target_amount numeric not null,
  saved_amount numeric default 0,
  deadline date,
  created_at timestamptz default now()
);

-- ── ai_logs (written by server with service key) ──
create table if not exists public.ai_logs (
  id bigserial primary key,
  user_id uuid references auth.users on delete set null,
  task text,
  provider text,
  model text,
  latency_ms int,
  created_at timestamptz default now()
);

-- ── chat history (optional: persist assistant conversations) ──
create table if not exists public.chat_messages (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  thread_id uuid default gen_random_uuid(),
  role text check (role in ('user', 'assistant', 'system')),
  content text,
  created_at timestamptz default now()
);

-- ═══ Row Level Security ═══
alter table public.profiles      enable row level security;
alter table public.accounts      enable row level security;
alter table public.transactions  enable row level security;
alter table public.goals         enable row level security;
alter table public.ai_logs       enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['accounts', 'transactions', 'goals', 'chat_messages'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

drop policy if exists "read own ai logs" on public.ai_logs;
create policy "read own ai logs" on public.ai_logs for select using (auth.uid() = user_id);

-- ═══ Realtime (live dashboard updates) ═══
do $$ begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null; end $$;
