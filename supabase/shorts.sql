-- Fournal shorts: separate short pieces of writing, many a day.
-- Paste into Supabase > SQL Editor and click Run (safe to run more than once).
-- Bodies arrive already encrypted by the browser (enc1:...), like entries.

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

notify pgrst, 'reload schema';
