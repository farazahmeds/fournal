-- Fournal: Help > Report a bug.
-- Paste into Supabase > SQL Editor and click Run. Safe to run again.
--
-- Reports are kept in the table bug_reports (Table Editor > bug_reports), which
-- the API can neither read nor write: the one way in is report_bug() below.
-- Each report is also emailed to the account(s) in public.owners, if
-- supabase/owner.sql has been run and the emails for boards work (pg_net, and the
-- Resend key in the vault: see supabase/boards-email.sql). Without them a report is
-- still kept in the table. No address is written in this file.

create table if not exists public.bug_reports (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  report  text not null,
  email   text not null default '',   -- only if the person typed one
  details text not null default ''    -- only what the form showed them
);
alter table public.bug_reports enable row level security;   -- no policies: the API sees nothing
revoke all on public.bug_reports from public, anon, authenticated;

-- Against spam: who sent something in the last hour, as a scrambled stamp that is
-- not tied to the report. Cleared as new reports come in.
create table if not exists public.bug_hits (
  who text not null,
  at  timestamptz not null default now()
);
alter table public.bug_hits enable row level security;
revoke all on public.bug_hits from public, anon, authenticated;

create table if not exists public.bug_cfg (
  one       boolean primary key default true check (one),
  salt      text not null default gen_random_uuid()::text,
  from_addr text not null default 'Fournal bugs <bugs@fournal.net>',
  per_hour  int not null default 5,     -- from one person
  per_day   int not null default 100    -- from everybody
);
insert into public.bug_cfg(one) values (true) on conflict do nothing;
alter table public.bug_cfg enable row level security;
revoke all on public.bug_cfg from public, anon, authenticated;

-- answers 'ok', 'wait' (too many from this person) or 'full' (too many today)
create or replace function public.report_bug(p_report text, p_email text default '', p_details text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.bug_cfg; h json; me text; k text; dest jsonb; n bigint;
  r text := btrim(coalesce(p_report, ''), E' \t\r\n');
  m text := btrim(coalesce(p_email, ''));
  d text := left(btrim(coalesce(p_details, '')), 1000);
begin
  if length(r) < 3 or length(r) > 4000 then raise exception 'bad report' using errcode = '22023'; end if;
  if m <> '' and (length(m) > 200 or m !~ '^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$') then raise exception 'bad email' using errcode = '22023'; end if;
  select * into c from public.bug_cfg limit 1;

  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
  me := coalesce(auth.uid()::text, h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), 'unknown');
  me := encode(sha256(convert_to(c.salt || me, 'UTF8')), 'hex');

  perform pg_advisory_xact_lock(hashtext('fournal-bug-report'));   -- one at a time, so the counts hold
  delete from public.bug_hits where at < now() - interval '1 hour';
  if (select count(*) from public.bug_hits where who = me) >= c.per_hour then return 'wait'; end if;
  if (select count(*) from public.bug_reports where at > now() - interval '1 day') >= c.per_day then return 'full'; end if;
  insert into public.bug_hits(who) values (me);
  insert into public.bug_reports(report, email, details) values (r, m, d) returning id into n;

  -- the email is a bonus: if anything about it fails, the report is still kept
  begin
    select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_key' limit 1;
    select jsonb_agg(u.email) into dest from public.owners o join auth.users u on u.id = o.user_id where u.email is not null;
    if coalesce(k, '') <> '' and dest is not null then
      perform net.http_post(
        url := 'https://api.resend.com/emails',
        headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
        body := jsonb_build_object('from', c.from_addr, 'to', dest,
          'subject', 'Bug report ' || n || ': ' || left(regexp_replace(r, '\s+', ' ', 'g'), 70),
          'text', r || chr(10) || chr(10) || '--' || chr(10)
            || case when m <> '' then 'They would like an answer at: ' || m || chr(10)
                 || '(Replying to this email does not reach them. Write to them from the address you want them to see.)'
               else 'They left no email address.' end
            || case when d <> '' then chr(10) || chr(10) || d else '' end));
    end if;
  exception when others then raise warning 'bug report % kept, not emailed: %', n, sqlerrm;
  end;
  return 'ok';
end $$;
revoke all on function public.report_bug(text, text, text) from public;
grant execute on function public.report_bug(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
