-- Fournal database setup. Paste into Supabase > SQL Editor and click Run.
-- Each person can only read and write their own rows (row-level security).

create table if not exists public.entries (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  body       text not null default '',
  words      integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  color      text,
  updated_at timestamptz not null default now()
);

-- Newer Supabase projects don't give the API access to new tables by default.
-- Logged-in users may use these tables; the policies below limit them to their own rows.
grant select, insert, update, delete on public.entries, public.settings to authenticated;

alter table public.entries  enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Scratch pages, folders, trash, history, pictures (also in shorts.sql; named after the old shorts).
create table if not exists public.shorts (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  body       text not null default '',
  words      integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

grant select, insert, update, delete on public.shorts to authenticated;

alter table public.shorts enable row level security;

drop policy if exists "own shorts" on public.shorts;
create policy "own shorts" on public.shorts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Make the API see the new tables right away.
notify pgrst, 'reload schema';
