-- Fournal: sharing one page by link (SHARE). Paste into Supabase > SQL Editor
-- and click Run. Safe to run again.
--
-- What the database sees: a random id per shared page, who owns it, its mode
-- (public, private or edit) and the page encrypted with a key that exists only
-- in the link, after the # (browsers never send that part to any server).
-- So, as with your journal, nobody who runs the database can read a shared page.
--
-- The owner reads and changes their own shares directly (row-level security).
-- Everyone else goes through the functions below, which check the mode:
--   public  - anyone with the link can read it, no account needed
--   private - anyone logged in to Fournal with the link can read it
--   edit    - anyone logged in to Fournal with the link can read and change it
--   colab   - like edit, and whoever opens the link joins the page: it stays in
--             their own Fournal until the owner removes them or they leave.
--             Colab links never expire.
-- Deleting the row (SHARE OFF) makes the link dead for everyone. A link with
-- expires_at in the past works for nobody but its owner (who can extend it).
-- A public link with burn on (burn after reading) works once: the first person
-- to open it gets the page and the row is deleted in the same step, so the link
-- is dead for everyone after. The owner opening it while logged in does not count.

create table if not exists public.shares (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{22,64}$'),
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mode       text not null default 'public' check (mode in ('public','private','edit')),
  body       text not null default '' check (char_length(body) <= 4000000),
  ver        bigint not null default 1,
  okey       text not null default '' check (char_length(okey) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shares_owner on public.shares(owner);
-- when the link stops working (null: never); added after the first version, so also:
alter table public.shares add column if not exists expires_at timestamptz;
-- burn after reading (public links only): the first open deletes the row
alter table public.shares add column if not exists burn boolean not null default false;
-- colab came later: let the mode be it
alter table public.shares drop constraint if exists shares_mode_check;
alter table public.shares add constraint shares_mode_check check (mode in ('public','private','edit','colab'));

-- who joined a colab page. label is their name, encrypted with the link's key,
-- so only people with the link can read it. state 'out' = removed by the owner
-- (they cannot come back with the same link). Only reached through the functions below.
create table if not exists public.share_people (
  share_id  text not null references public.shares(id) on delete cascade,
  uid       uuid not null references auth.users(id) on delete cascade,
  label     text not null default '' check (char_length(label) <= 4000),
  state     text not null default 'in' check (state in ('in','out')),
  joined_at timestamptz not null default now(),
  seen_at   timestamptz not null default now(),
  primary key (share_id, uid)
);
alter table public.share_people enable row level security;
revoke all on public.share_people from anon, authenticated;

-- earlier versions of a shared page, each encrypted with the link's key
create table if not exists public.share_log (
  share_id text not null references public.shares(id) on delete cascade,
  n        bigint generated always as identity,
  at       timestamptz not null default now(),
  blob     text not null check (char_length(blob) <= 4000000),
  primary key (share_id, n)
);

alter table public.shares    enable row level security;
alter table public.share_log enable row level security;

grant select, insert, update, delete on public.shares    to authenticated;
grant select, insert, delete         on public.share_log to authenticated;

drop policy if exists "own shares" on public.shares;
create policy "own shares" on public.shares
  for all to authenticated
  using ((select auth.uid()) = owner)
  with check ((select auth.uid()) = owner);

drop policy if exists "own share log" on public.share_log;
create policy "own share log" on public.share_log
  for all to authenticated
  using (exists (select 1 from public.shares s where s.id = share_id and s.owner = (select auth.uid())))
  with check (exists (select 1 from public.shares s where s.id = share_id and s.owner = (select auth.uid())));

-- open a shared page by its id
-- (opening a colab page joins it, unless the owner removed you)
create or replace function public.share_open(p_id text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s public.shares; st text;
begin
  select * into s from public.shares where id = p_id;
  if not found then return null; end if;
  if s.mode <> 'colab' and s.expires_at is not null and s.expires_at <= now() and s.owner is distinct from auth.uid() then return null; end if;
  if s.mode <> 'public' and auth.uid() is null then
    return jsonb_build_object('mode', s.mode, 'login', true);
  end if;
  if s.mode = 'colab' and s.owner <> auth.uid() then
    select state into st from public.share_people where share_id = p_id and uid = auth.uid();
    if st = 'out' then return jsonb_build_object('mode', s.mode, 'out', true); end if;
    insert into public.share_people(share_id, uid) values (p_id, auth.uid())
      on conflict (share_id, uid) do update set seen_at = now();
  end if;
  -- burn after reading: this open uses the link up. The delete locks the row, so
  -- if two people open it at the same moment only one of them gets the page.
  if s.burn and s.mode = 'public' and s.owner is distinct from auth.uid() then
    delete from public.shares where id = p_id and burn;
    if not found then return null; end if;
    return jsonb_build_object('mode', s.mode, 'body', s.body, 'ver', s.ver,
      'mine', false, 'at', s.updated_at, 'expires', s.expires_at, 'burned', true);
  end if;
  return jsonb_build_object('mode', s.mode, 'body', s.body, 'ver', s.ver,
    'mine', s.owner = auth.uid(), 'at', s.updated_at, 'expires', s.expires_at);
end $$;

-- save a new text, only on top of the version the writer last saw (p_ver);
-- otherwise nothing changes and the newer text comes back to be merged
create or replace function public.share_save(p_id text, p_ver bigint, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.shares; me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('ok', false, 'err', 'login'); end if;
  if char_length(p_body) > 4000000 then return jsonb_build_object('ok', false, 'err', 'size'); end if;
  select * into s from public.shares where id = p_id for update;
  if not found or (s.owner <> me and s.mode <> 'colab' and s.expires_at is not null and s.expires_at <= now()) then return jsonb_build_object('ok', false, 'err', 'gone'); end if;
  if s.owner <> me and s.mode not in ('edit','colab') then return jsonb_build_object('ok', false, 'err', 'mode', 'mode', s.mode); end if;
  if s.owner <> me and s.mode = 'colab' and not exists (select 1 from public.share_people where share_id = p_id and uid = me and state = 'in') then
    return jsonb_build_object('ok', false, 'err', 'out'); end if;
  if s.ver <> p_ver then return jsonb_build_object('ok', false, 'ver', s.ver, 'body', s.body, 'mode', s.mode); end if;
  update public.shares set body = p_body, ver = s.ver + 1, updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'ver', s.ver + 1, 'mode', s.mode);
end $$;

-- may this person (not the owner) change the page?
create or replace function public.share_can_edit(s public.shares, me uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when s.mode = 'edit'  then s.expires_at is null or s.expires_at > now()
    when s.mode = 'colab' then exists (select 1 from public.share_people p where p.share_id = s.id and p.uid = me and p.state = 'in')
    else false end
$$;

-- add a version to the page's history (owner, or anyone when it is edit)
create or replace function public.share_log_add(p_id text, p_blob text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare s public.shares; me uuid := auth.uid();
begin
  if me is null or char_length(p_blob) > 4000000 then return false; end if;
  select * into s from public.shares where id = p_id;
  if not found or (s.owner <> me and not public.share_can_edit(s, me)) then return false; end if;
  insert into public.share_log(share_id, blob) values (p_id, p_blob);
  -- keep the newest 300
  delete from public.share_log l where l.share_id = p_id and l.n <
    (select min(n) from (select n from public.share_log where share_id = p_id order by n desc limit 300) t);
  return true;
end $$;

-- the page's history, for its owner and, when it is edit, its editors
create or replace function public.share_log_get(p_id text, p_after bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.shares; me uuid := auth.uid();
begin
  select * into s from public.shares where id = p_id;
  if not found or me is null or (s.owner <> me and not public.share_can_edit(s, me)) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('n', n, 'blob', blob) order by n)
    from public.share_log where share_id = p_id and n > p_after), '[]'::jsonb);
end $$;

-- colab: a collaborator sets their name (encrypted with the link's key)
create or replace function public.share_label(p_id text, p_label text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or char_length(p_label) > 4000 then return false; end if;
  update public.share_people set label = p_label, seen_at = now() where share_id = p_id and uid = auth.uid() and state = 'in';
  return found;
end $$;

-- colab: a collaborator leaves the page (the link would let them join again)
create or replace function public.share_leave(p_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.share_people where share_id = p_id and uid = auth.uid() and state = 'in';
  return found;
end $$;

-- the owner: everyone who joined any of their pages
create or replace function public.share_people_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.share_id, 'uid', p.uid, 'label', p.label, 'state', p.state,
    'joined', p.joined_at, 'seen', p.seen_at) order by p.joined_at), '[]'::jsonb)
  from public.share_people p join public.shares s on s.id = p.share_id
  where s.owner = auth.uid()
$$;

-- the owner removes someone (p_out true) or lets them back (false)
create or replace function public.share_set_person(p_id text, p_uid uuid, p_out boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shares where id = p_id and owner = auth.uid()) then return false; end if;
  if p_out then
    insert into public.share_people(share_id, uid, state) values (p_id, p_uid, 'out')
      on conflict (share_id, uid) do update set state = 'out';
  else
    delete from public.share_people where share_id = p_id and uid = p_uid;
  end if;
  return true;
end $$;

-- pages shared with me: is each still there for me? 'gone', 'out' (removed) or its mode
create or replace function public.share_check(p_ids text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(i, coalesce((
    select case
      when s.mode = 'colab' and exists (select 1 from public.share_people p where p.share_id = s.id and p.uid = auth.uid() and p.state = 'out') then 'out'
      when s.mode <> 'colab' and s.expires_at is not null and s.expires_at <= now() then 'gone'
      else s.mode end
    from public.shares s where s.id = i), 'gone')), '{}'::jsonb)
  from unnest(p_ids[1:300]) i
$$;

revoke all on function public.share_can_edit(public.shares, uuid) from public;
revoke all on function public.share_label(text, text)       from public;
revoke all on function public.share_leave(text)             from public;
revoke all on function public.share_people_mine()           from public;
revoke all on function public.share_set_person(text, uuid, boolean) from public;
revoke all on function public.share_check(text[])           from public;
grant execute on function public.share_label(text, text)       to authenticated;
grant execute on function public.share_leave(text)             to authenticated;
grant execute on function public.share_people_mine()           to authenticated;
grant execute on function public.share_set_person(text, uuid, boolean) to authenticated;
grant execute on function public.share_check(text[])           to authenticated;

revoke all on function public.share_open(text)              from public;
revoke all on function public.share_save(text, bigint, text) from public;
revoke all on function public.share_log_add(text, text)     from public;
revoke all on function public.share_log_get(text, bigint)   from public;
grant execute on function public.share_open(text)              to anon, authenticated;
grant execute on function public.share_save(text, bigint, text) to authenticated;
grant execute on function public.share_log_add(text, text)     to authenticated;
grant execute on function public.share_log_get(text, bigint)   to authenticated;

-- Make the API see the new tables and functions right away.
notify pgrst, 'reload schema';
