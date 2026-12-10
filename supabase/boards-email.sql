-- Fournal: emails for task boards (reminders, finished tasks, new tasks for you).
-- Run supabase/boards.sql first. Then, once you have a Resend API key:
--
--   1. Supabase > Database > Extensions: turn on pg_cron and pg_net
--      (or let the two "create extension" lines below do it).
--   2. Put your Resend key in the vault, ONCE, in its own query (never commit it):
--        select vault.create_secret('re_xxxxxxxx', 'resend_key');
--      To change it later:
--        select vault.update_secret((select id from vault.secrets where name = 'resend_key'), 're_new');
--   3. Run this whole file. Safe to run again.
--
-- Every minute the database looks for reminders whose time has come and for new
-- "finished", "assigned" and "@mention" events, and sends them in one batch
-- through Resend. Emails carry no task text unless the board's owner turned on
-- "Task names in emails"; they link to the board without its key (the key is
-- already in each member's own account), so an email never opens a board alone.
-- Each person can turn each kind off per board (board menu > Email me).

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- where emails come from and what they link to
create table if not exists public.board_mail_cfg (
  one       boolean primary key default true check (one),
  from_addr text not null default 'Fournal <reminders@fournal.net>',
  site      text not null default 'https://www.fournal.net',
  per_tick  int  not null default 40
);
insert into public.board_mail_cfg(one) values (true) on conflict do nothing;
alter table public.board_mail_cfg enable row level security;
revoke all on public.board_mail_cfg from anon, authenticated;

create or replace function public.board_mail_when(t timestamptz, z text)
returns text language sql stable set search_path = '' as $$
  select to_char(t at time zone coalesce(nullif(z, ''), 'UTC'), 'Dy DD Mon, HH24:MI')
    || case when coalesce(z, 'UTC') = 'UTC' then ' UTC' else '' end
$$;

create or replace function public.board_mail_tick()
returns int language plpgsql security definer set search_path = '' as $$
declare
  c public.board_mail_cfg; k text; mails jsonb := '[]'::jsonb; r record; cnt int := 0;
  subj text; txt text; link text;
begin
  select * into c from public.board_mail_cfg limit 1;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_key' limit 1;
  if k is null or k = '' then return 0; end if;

  -- 1. reminders whose time has come (skip ones more than a day late)
  for r in
    select d.*, m.tz, u.email, b.mail_names, b.name_plain from public.board_due d
      join public.board_members m on m.board_id = d.board_id and m.uid = d.uid and m.state = 'in' and m.mail_due
      join public.boards b on b.id = d.board_id
      join auth.users u on u.id = d.uid
    where d.sent_at is null and d.remind_at <= now() and d.remind_at > now() - interval '1 day' and u.email is not null
    order by d.remind_at limit c.per_tick
  loop
    link := c.site || '/#b/' || r.board_id;
    subj := case when r.mail_names and r.title_plain <> '' then 'Due ' || public.board_mail_when(r.due_at, r.tz) || ': ' || r.title_plain
                 else 'A task on your board is due ' || public.board_mail_when(r.due_at, r.tz) end;
    txt := 'Reminder from Fournal.' || chr(10) || chr(10)
      || case when r.mail_names and r.title_plain <> '' then 'Task: ' || r.title_plain || chr(10) else '' end
      || case when r.mail_names and r.name_plain <> '' then 'Board: ' || r.name_plain || chr(10) else '' end
      || 'Due: ' || public.board_mail_when(r.due_at, r.tz) || chr(10) || chr(10)
      || 'Open the board: ' || link || chr(10) || chr(10)
      || 'Turn these off on the board: menu > Email me.';
    mails := mails || jsonb_build_array(jsonb_build_object('from', c.from_addr, 'to', jsonb_build_array(r.email), 'subject', subj, 'text', txt));
    update public.board_due set sent_at = now() where board_id = r.board_id and card = r.card and uid = r.uid;
    cnt := cnt + 1;
  end loop;

  -- 2. finished, assigned, @mentioned (from the last day, not yet mailed)
  for r in
    select e.*, b.mail_names, b.name_plain from public.board_events e join public.boards b on b.id = e.board_id
    where not e.mailed and e.kind in ('done','assign','mention') and e.at > now() - interval '1 day'
    order by e.n limit c.per_tick
  loop
    update public.board_events set mailed = true where n = r.n;
    link := c.site || '/#b/' || r.board_id;
    subj := case r.kind
      when 'done' then case when r.mail_names and r.title_plain <> '' then 'Finished: ' || r.title_plain else 'A task was finished on your board' end
      when 'assign' then case when r.mail_names and r.title_plain <> '' then 'New task for you: ' || r.title_plain else 'You have a new task on a board' end
      else case when r.mail_names and r.title_plain <> '' then 'You were mentioned on: ' || r.title_plain else 'You were mentioned on a board' end end;
    txt := subj || chr(10) || chr(10)
      || case when r.mail_names and r.name_plain <> '' then 'Board: ' || r.name_plain || chr(10) || chr(10) else '' end
      || 'Open the board: ' || link || chr(10) || chr(10)
      || 'Turn these off on the board: menu > Email me.';
    mails := mails || coalesce((
      select jsonb_agg(jsonb_build_object('from', c.from_addr, 'to', jsonb_build_array(u.email), 'subject', subj, 'text', txt))
      from public.board_members m join auth.users u on u.id = m.uid
      where m.board_id = r.board_id and m.state = 'in' and m.uid is distinct from r.actor and u.email is not null
        and case r.kind
          when 'done' then m.mail_done = 'all' or (m.mail_done = 'mine' and m.uid = any(coalesce(r.target, '{}')))
          else m.mail_assign and m.uid = any(coalesce(r.target, '{}')) end), '[]'::jsonb);
    cnt := cnt + 1;
  end loop;

  -- Resend takes up to 100 emails in one batch call
  if jsonb_array_length(mails) > 0 then
    perform net.http_post(
      url := 'https://api.resend.com/emails/batch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
      body := (select jsonb_agg(x) from (select x from jsonb_array_elements(mails) x limit 100) t));
  end if;
  return jsonb_array_length(mails);
end $$;
revoke all on function public.board_mail_tick() from public, anon, authenticated;

-- every minute
do $$ begin perform cron.unschedule('fournal-board-mail'); exception when others then null; end $$;
select cron.schedule('fournal-board-mail', '* * * * *', 'select public.board_mail_tick()');
