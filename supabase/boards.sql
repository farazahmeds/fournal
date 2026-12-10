-- Fournal: task boards (BOARDS). Paste into Supabase > SQL Editor and click Run.
-- Safe to run again.
--
-- What the database sees: a random id per board, who is on it and in which role,
-- and the board's lists, cards and comments, each encrypted with the board's own
-- key. That key exists only in the invite link (after the #, which browsers never
-- send to a server) and, for each person on the board, sealed with their own
-- journal key. So nobody who runs the database can read a board.
--
-- What the database does see, so it can work: who is on which board, when things
-- change, and for cards with a reminder, the due time (so a reminder email can go
-- out). Task names are only stored readable if the board's owner turns on
-- "Task names in emails" (mail_names); otherwise emails say only that a task is due.
--
-- Roles: owner (one per board), edit (change anything), view (read only).
-- Joining: a logged-in person who opens the invite link joins in the link's role
-- (boards.invite), unless the owner turned the link off or removed them.

create table if not exists public.boards (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{16,64}$'),
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invite     text not null default 'edit' check (invite in ('edit','view','off')),
  mail_names boolean not null default false,
  name_plain text not null default '' check (char_length(name_plain) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists boards_owner on public.boards(owner);

-- who is on a board. label = their name, encrypted with the board key.
-- seal = the board key, encrypted with that person's own journal key (only they
-- can open it), so the board opens on any of their devices without the link.
-- state 'out' = removed by the owner (the link will not let them back in).
create table if not exists public.board_members (
  board_id    text not null references public.boards(id) on delete cascade,
  uid         uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'edit' check (role in ('owner','edit','view')),
  state       text not null default 'in' check (state in ('in','out')),
  label       text not null default '' check (char_length(label) <= 4000),
  seal        text not null default '' check (char_length(seal) <= 4000),
  mail_due    boolean not null default true,   -- email me reminders for my tasks
  mail_done   text not null default 'mine' check (mail_done in ('all','mine','off')), -- when tasks are finished
  mail_assign boolean not null default true,   -- when someone gives me a task or @mentions me
  joined_at   timestamptz not null default now(),
  primary key (board_id, uid)
);
create index if not exists board_members_uid on public.board_members(uid);
-- their time zone, so reminder emails show local times
alter table public.board_members add column if not exists tz text not null default 'UTC' check (char_length(tz) <= 64);

-- the lists, cards and comments, one row each, encrypted with the board key.
-- deleted rows stay as empty tombstones so every device learns of the delete.
create table if not exists public.board_items (
  board_id   text not null references public.boards(id) on delete cascade,
  id         text not null check (id ~ '^[a-z][A-Za-z0-9_-]{0,40}$'),
  body       text not null default '' check (char_length(body) <= 300000),
  deleted    boolean not null default false,
  by         uuid default auth.uid(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (board_id, id)
);
create index if not exists board_items_since on public.board_items(board_id, updated_at);

-- what happened (for the activity list, the inbox, and emails). body is encrypted
-- with the board key; target = the people it is for (null: everyone on the board).
create table if not exists public.board_events (
  n           bigint generated always as identity primary key,
  board_id    text not null references public.boards(id) on delete cascade,
  at          timestamptz not null default now(),
  actor       uuid default auth.uid(),
  kind        text not null check (kind in ('done','assign','mention','comment','move','add','join','due')),
  card        text not null default '' check (char_length(card) <= 64),
  target      uuid[],
  body        text not null default '' check (char_length(body) <= 20000),
  title_plain text not null default '' check (char_length(title_plain) <= 300),
  mailed      boolean not null default false
);
create index if not exists board_events_board on public.board_events(board_id, n);

-- reminders waiting to be emailed: one row per card and person
create table if not exists public.board_due (
  board_id    text not null references public.boards(id) on delete cascade,
  card        text not null check (char_length(card) <= 64),
  uid         uuid not null references auth.users(id) on delete cascade,
  due_at      timestamptz not null,
  remind_at   timestamptz not null,
  title_plain text not null default '' check (char_length(title_plain) <= 300),
  sent_at     timestamptz,
  primary key (board_id, card, uid)
);
create index if not exists board_due_when on public.board_due(remind_at) where sent_at is null;

alter table public.boards        enable row level security;
alter table public.board_members enable row level security;
alter table public.board_items   enable row level security;
alter table public.board_events  enable row level security;
alter table public.board_due     enable row level security;

-- my role on a board, or null
create or replace function public.board_role(p_id text)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.board_members where board_id = p_id and uid = auth.uid() and state = 'in'
$$;
revoke all on function public.board_role(text) from public;
grant execute on function public.board_role(text) to authenticated;

revoke all on public.boards, public.board_members, public.board_items, public.board_events, public.board_due from anon;
revoke all on public.boards, public.board_members, public.board_due from authenticated;
grant select, update, delete on public.boards to authenticated;
grant select on public.board_members to authenticated;
grant select, insert, update on public.board_items to authenticated;
grant select, insert on public.board_events to authenticated;

drop policy if exists "board members read" on public.boards;
create policy "board members read" on public.boards for select to authenticated
  using (public.board_role(id) is not null);
drop policy if exists "board owner changes" on public.boards;
create policy "board owner changes" on public.boards for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
drop policy if exists "board owner deletes" on public.boards;
create policy "board owner deletes" on public.boards for delete to authenticated
  using (owner = (select auth.uid()));

-- only my own rows (with my sealed key); the people on a board come from board_people()
drop policy if exists "my memberships" on public.board_members;
create policy "my memberships" on public.board_members for select to authenticated
  using (uid = (select auth.uid()));

drop policy if exists "board items read" on public.board_items;
create policy "board items read" on public.board_items for select to authenticated
  using (public.board_role(board_id) is not null);
drop policy if exists "board items add" on public.board_items;
create policy "board items add" on public.board_items for insert to authenticated
  with check (public.board_role(board_id) in ('owner','edit'));
drop policy if exists "board items change" on public.board_items;
create policy "board items change" on public.board_items for update to authenticated
  using (public.board_role(board_id) in ('owner','edit'))
  with check (public.board_role(board_id) in ('owner','edit'));

drop policy if exists "board events read" on public.board_events;
create policy "board events read" on public.board_events for select to authenticated
  using (public.board_role(board_id) is not null);
drop policy if exists "board events add" on public.board_events;
create policy "board events add" on public.board_events for insert to authenticated
  with check (public.board_role(board_id) is not null and actor = (select auth.uid()) and mailed = false);

-- the server keeps the time and the writer of every change (clients cannot fake them)
create or replace function public.board_items_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp(); new.by := auth.uid();
  if new.deleted then new.body := ''; end if;
  return new;
end $$;
drop trigger if exists board_items_stamp on public.board_items;
create trigger board_items_stamp before insert or update on public.board_items
  for each row execute function public.board_items_stamp();

-- a new board: the board row and its owner, in one step
create or replace function public.board_create(p_id text, p_label text, p_seal text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  insert into public.boards(id, owner) values (p_id, auth.uid());
  insert into public.board_members(board_id, uid, role, label, seal) values (p_id, auth.uid(), 'owner', p_label, p_seal);
  return true;
end $$;

-- open an invite link: join the board (or say why not)
create or replace function public.board_join(p_id text, p_label text, p_seal text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.boards; m public.board_members;
begin
  if auth.uid() is null then return jsonb_build_object('login', true); end if;
  select * into b from public.boards where id = p_id;
  if not found then return null; end if;
  select * into m from public.board_members where board_id = p_id and uid = auth.uid();
  if found and m.state = 'out' then return jsonb_build_object('out', true); end if;
  if found then
    update public.board_members set label = p_label, seal = p_seal where board_id = p_id and uid = auth.uid();
    return jsonb_build_object('role', m.role, 'was', true);
  end if;
  if b.invite = 'off' then return jsonb_build_object('off', true); end if;
  insert into public.board_members(board_id, uid, role, label, seal) values (p_id, auth.uid(), b.invite, p_label, p_seal);
  insert into public.board_events(board_id, kind, actor) values (p_id, 'join', auth.uid());
  return jsonb_build_object('role', b.invite);
end $$;

-- my boards: role, my sealed key, my email choices, the link's role
create or replace function public.board_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.board_id, 'role', m.role, 'seal', m.seal,
    'invite', b.invite, 'mail_names', b.mail_names, 'mail_due', m.mail_due, 'mail_done', m.mail_done,
    'mail_assign', m.mail_assign, 'n', (select count(*) from public.board_members x where x.board_id = m.board_id and x.state = 'in'))), '[]'::jsonb)
  from public.board_members m join public.boards b on b.id = m.board_id
  where m.uid = auth.uid() and m.state = 'in'
$$;

-- everyone on a board (for the people on it); removed people only for the owner
create or replace function public.board_people(p_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('uid', m.uid, 'role', m.role, 'state', m.state, 'label', m.label,
    'joined', m.joined_at) order by m.joined_at), '[]'::jsonb)
  from public.board_members m
  where m.board_id = p_id and public.board_role(p_id) is not null
    and (m.state = 'in' or public.board_role(p_id) = 'owner')
$$;

-- my name on a board (encrypted with its key) and my email choices
create or replace function public.board_me(p_id text, p_label text, p_due boolean, p_done text, p_assign boolean, p_tz text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.board_members set
    label = coalesce(p_label, label), mail_due = coalesce(p_due, mail_due),
    tz = case when p_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then p_tz else tz end,
    mail_done = case when p_done in ('all','mine','off') then p_done else mail_done end,
    mail_assign = coalesce(p_assign, mail_assign)
  where board_id = p_id and uid = auth.uid() and state = 'in';
  return found;
end $$;

-- the owner: change someone's role, remove them ('out') or let them back ('in')
create or replace function public.board_set_member(p_id text, p_uid uuid, p_role text, p_state text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if public.board_role(p_id) is distinct from 'owner' or p_uid = auth.uid() then return false; end if;
  if p_state = 'gone' then delete from public.board_members where board_id = p_id and uid = p_uid; return found; end if;
  update public.board_members set
    role = case when p_role in ('edit','view') then p_role else role end,
    state = case when p_state in ('in','out') then p_state else state end
  where board_id = p_id and uid = p_uid and role <> 'owner';
  if not found then return false; end if;
  if p_state = 'out' then delete from public.board_due where board_id = p_id and uid = p_uid; end if;
  return true;
end $$;

-- leave a board (not the owner: the owner deletes it)
create or replace function public.board_leave(p_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.board_due where board_id = p_id and uid = auth.uid();
  delete from public.board_members where board_id = p_id and uid = auth.uid() and role <> 'owner';
  return found;
end $$;

-- a card's reminder: who gets it and when (empty p_uids or null p_due clears it).
-- p_title is '' unless the owner turned on task names in emails.
create or replace function public.board_due_set(p_id text, p_card text, p_due timestamptz, p_remind timestamptz, p_uids uuid[], p_title text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r text := public.board_role(p_id); names boolean;
begin
  if r is null or r = 'view' then return false; end if;
  select mail_names into names from public.boards where id = p_id;
  delete from public.board_due d where d.board_id = p_id and d.card = p_card
    and (p_due is null or not (d.uid = any(coalesce(p_uids, '{}'))) or d.due_at <> p_due or d.remind_at <> p_remind);
  if p_due is null or p_remind is null then return true; end if;
  insert into public.board_due(board_id, card, uid, due_at, remind_at, title_plain)
    select p_id, p_card, m.uid, p_due, p_remind, case when names then left(coalesce(p_title, ''), 300) else '' end
    from public.board_members m where m.board_id = p_id and m.state = 'in' and m.uid = any(coalesce(p_uids, '{}'))
  on conflict (board_id, card, uid) do update set title_plain = excluded.title_plain;
  return true;
end $$;

revoke all on function public.board_create(text, text, text) from public;
revoke all on function public.board_join(text, text, text) from public;
revoke all on function public.board_mine() from public;
revoke all on function public.board_people(text) from public;
revoke all on function public.board_me(text, text, boolean, text, boolean, text) from public;
revoke all on function public.board_set_member(text, uuid, text, text) from public;
revoke all on function public.board_leave(text) from public;
revoke all on function public.board_due_set(text, text, timestamptz, timestamptz, uuid[], text) from public;
grant execute on function public.board_create(text, text, text) to authenticated;
grant execute on function public.board_join(text, text, text) to authenticated;
grant execute on function public.board_mine() to authenticated;
grant execute on function public.board_people(text) to authenticated;
grant execute on function public.board_me(text, text, boolean, text, boolean, text) to authenticated;
grant execute on function public.board_set_member(text, uuid, text, text) to authenticated;
grant execute on function public.board_leave(text) to authenticated;
grant execute on function public.board_due_set(text, text, timestamptz, timestamptz, uuid[], text) to authenticated;

-- Make the API see the new tables and functions right away.
notify pgrst, 'reload schema';
