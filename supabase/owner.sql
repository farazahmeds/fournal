-- Owner view: lets ONE account see how many people use Fournal (counts only).
-- Paste into Supabase > SQL Editor, put your own email on the marked line, and click Run.
-- Nobody else can call it: the database checks the caller against public.owners,
-- a table the API cannot read or write. It never returns emails or entries.

create table if not exists public.owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.owners enable row level security;   -- no policies: the API sees nothing
revoke all on public.owners from anon, authenticated;

insert into public.owners (user_id)
select id from auth.users where lower(email) = lower('YOUR-EMAIL-HERE')   -- <- your email
on conflict do nothing;

create or replace function public.owner_stats()
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.owners where user_id = auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return json_build_object(
    'accounts',  (select count(*) from auth.users),
    'confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'new7',      (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'new30',     (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'seen7',     (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'seen30',    (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'wrote7',    (select count(distinct user_id) from public.entries where updated_at > now() - interval '7 days' and body <> ''),
    'wrote30',   (select count(distinct user_id) from public.entries where updated_at > now() - interval '30 days' and body <> ''),
    'writers',   (select count(distinct user_id) from public.entries where body <> ''),
    'entries',   (select count(*) from public.entries where body <> ''),
    'signups',   (select coalesce(json_agg(json_build_array(m, n) order by m), '[]'::json) from (
                    select to_char(date_trunc('month', created_at), 'YYYY-MM') as m, count(*) as n
                    from auth.users where created_at > date_trunc('month', now()) - interval '11 months'
                    group by 1) s)
  );
end;
$$;

revoke all on function public.owner_stats() from public, anon;
grant execute on function public.owner_stats() to authenticated;

notify pgrst, 'reload schema';
