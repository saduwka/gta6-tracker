-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

-- Private: each user's full progress (found, notes, pins, tasks). Only the owner can read or write it.
create table if not exists public.progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  state      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Public to signed-in users: the "Friends" list. Only the name and counters, never notes or pins.
create table if not exists public.friends_stats (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (char_length(username) between 2 and 24),
  found      int  not null default 0 check (found >= 0),
  total      int  not null default 0 check (total >= 0),
  by_cat     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create unique index if not exists friends_stats_username_key on public.friends_stats (lower(username));

alter table public.progress      enable row level security;
alter table public.friends_stats enable row level security;

-- New Supabase projects do not grant table access to API roles by default; RLS below still limits rows.
grant select, insert, update, delete on public.progress      to authenticated;
grant select, insert, update, delete on public.friends_stats to authenticated;

drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "friends read" on public.friends_stats;
create policy "friends read" on public.friends_stats
  for select to authenticated using (true);

drop policy if exists "friends insert own" on public.friends_stats;
create policy "friends insert own" on public.friends_stats
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "friends update own" on public.friends_stats;
create policy "friends update own" on public.friends_stats
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "friends delete own" on public.friends_stats;
create policy "friends delete own" on public.friends_stats
  for delete to authenticated using (user_id = (select auth.uid()));

-- Sign-up form asks "is this name free?" before creating the account. Reveals only whether a name exists.
create or replace function public.username_taken(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.friends_stats where lower(username) = lower(trim(name)));
$$;
revoke all on function public.username_taken(text) from public;
grant execute on function public.username_taken(text) to anon, authenticated;

-- "Delete account" button: removes the caller's auth user; progress and stats go with it (on delete cascade).
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
