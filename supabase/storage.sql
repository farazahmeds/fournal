-- Fournal: Settings > Storage. Paste into Supabase > SQL Editor and click Run.
-- Safe to run again (it keeps the numbers you set).
--
-- Each person's share = the space you have, divided by the people you plan for.
-- 450 MB for 45 people = 10 MB each (the free plan has 500 MB; the rest is left
-- for Supabase itself). To change it, run this with your own numbers:
--
--   update public.storage_plan set space_mb = 450, people = 45;
--
-- At the limit, Fournal stops adding new files to the boards a person made.
-- Writing always saves: the database itself refuses nothing.

create table if not exists public.storage_plan (
  one      boolean primary key default true check (one),
  space_mb int not null default 450 check (space_mb > 0),
  people   int not null default 45 check (people > 0)
);
insert into public.storage_plan(one) values (true) on conflict do nothing;
alter table public.storage_plan enable row level security;   -- no policies: the API sees nothing
revoke all on public.storage_plan from public, anon, authenticated;

-- One person's sizes in bytes, by kind, and the share. Not callable from outside.
-- pg_column_size is the size as stored, read without opening the text itself;
-- 150 is roughly what a row costs besides its text. A board or a shared page
-- counts for the person who made it.
create or replace function public.storage_of(me uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  lim bigint; e bigint; p bigint; h bigint; i bigint; o bigint;
  b bigint := 0; s bigint := 0; x bigint;
begin
  if me is null then return null; end if;
  select space_mb::bigint * 1048576 / people into lim from public.storage_plan;
  select coalesce(sum(pg_column_size(body) + 150), 0) into e from public.entries where user_id = me;
  -- ids in shorts: v... earlier versions, i... pictures, z... to-dos, deleted pages, folders
  select coalesce(sum(n) filter (where k not in ('v','i','z')), 0), coalesce(sum(n) filter (where k = 'v'), 0),
         coalesce(sum(n) filter (where k = 'i'), 0), coalesce(sum(n) filter (where k = 'z'), 0)
    into p, h, i, o
    from (select left(id, 1) as k, pg_column_size(body) + 150 as n from public.shorts where user_id = me) t;
  if to_regclass('public.board_items') is not null then
    select coalesce(sum(pg_column_size(t.body) + 150), 0) into b
      from public.board_items t join public.boards d on d.id = t.board_id where d.owner = me;
    select coalesce(sum(pg_column_size(t.body) + 150), 0) into x
      from public.board_events t join public.boards d on d.id = t.board_id where d.owner = me;
    b := b + x;
  end if;
  if to_regclass('public.shares') is not null then
    select coalesce(sum(pg_column_size(body) + 150), 0) into s from public.shares where owner = me;
    select coalesce(sum(pg_column_size(l.blob) + 150), 0) into x
      from public.share_log l join public.shares d on d.id = l.share_id where d.owner = me;
    s := s + x;
  end if;
  return json_build_object('limit', lim, 'pages', e + p, 'history', h, 'pictures', i, 'boards', b, 'shared', s, 'other', o);
end $$;
revoke all on function public.storage_of(uuid) from public, anon, authenticated;

-- my own sizes, for Settings > Storage
create or replace function public.storage_mine()
returns json language sql stable security definer set search_path = '' as $$
  select public.storage_of(auth.uid())
$$;
revoke all on function public.storage_mine() from public, anon;
grant execute on function public.storage_mine() to authenticated;

-- Is there room for a new file of this size? On a board it counts for whoever made
-- the board, so people on it get a yes or no, never that person's sizes.
-- p_board null: a board of mine that is not in the database yet. Null: not my board.
create or replace function public.storage_fits(p_board text, p_bytes bigint)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid(); j json;
begin
  if who is null then return null; end if;
  if p_board is not null then
    if coalesce(public.board_role(p_board), 'view') = 'view' then return null; end if;
    select owner into who from public.boards where id = p_board;
  end if;
  j := public.storage_of(who);
  return (j->>'pages')::bigint + (j->>'history')::bigint + (j->>'pictures')::bigint + (j->>'boards')::bigint
       + (j->>'shared')::bigint + (j->>'other')::bigint + greatest(p_bytes, 0) <= (j->>'limit')::bigint;
end $$;
revoke all on function public.storage_fits(text, bigint) from public, anon;
grant execute on function public.storage_fits(text, bigint) to authenticated;

notify pgrst, 'reload schema';
