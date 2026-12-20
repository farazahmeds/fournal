-- Fournal MCP: lets an AI app you connect (Claude, ChatGPT, Gemini, Cursor, ...) read your
-- journal and scratch pages and add to-dos and scratch pages.
-- Paste into Supabase > SQL Editor and click Run (safe to run more than once).
--
-- How it stays private:
--  * When you connect an app, the connect page (/connect) unlocks your journal key in your
--    browser with your Fournal password, then wraps it with a new random secret. Only the
--    wrapped copy is stored here; the secret goes to the app as its token and is never stored.
--    Rows here are useless without the token: they hold no secret, only its SHA-256 hash.
--  * The server (/mcp) gets the token with each request, unwraps the key in memory for that
--    request only, and reads rows through the functions below, which check the token's hash
--    and only ever touch the rows of the person who made it.
--  * MCP in Fournal lists your connected apps; removing one deletes its row, and its token
--    stops working at once.

create table if not exists public.mcp_grants (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind          text not null default 'oauth',      -- 'oauth' (app signed in) or 'token' (pasted token)
  client_id     text,
  client_name   text not null default '',
  client_host   text not null default '',
  redirect_uri  text,
  can_write     boolean not null default false,
  code_hash     text,                                -- the one-time code, until it is swapped for a token
  code_challenge text,
  code_expires  timestamptz,
  code_wrapped  text,
  token_hash    text,
  token_wrapped text,
  token_expires timestamptz,
  refresh_hash  text,
  refresh_wrapped text,
  refresh_expires timestamptz,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists mcp_grants_user on public.mcp_grants(user_id);

alter table public.mcp_grants enable row level security;
revoke all on public.mcp_grants from anon, authenticated;
-- you may see your own connected apps (no hashes or wrapped keys) and remove them
grant select (id, kind, client_name, client_host, can_write, created_at, last_used_at, token_expires, refresh_expires) on public.mcp_grants to authenticated;
grant delete on public.mcp_grants to authenticated;
drop policy if exists "own mcp grants" on public.mcp_grants;
create policy "own mcp grants" on public.mcp_grants
  for all to authenticated
  using ((select auth.uid()) = user_id);

-- the connect page: a new grant for the signed-in person. p_kind 'oauth' stores a one-time code
-- (10 minutes); 'token' stores a token at once (one year).
create or replace function public.mcp_grant_new(p_kind text, p_client_id text, p_client_name text, p_client_host text,
  p_redirect text, p_challenge text, p_hash text, p_wrapped text, p_write boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_kind not in ('oauth','token') or coalesce(p_hash,'') !~ '^[0-9a-f]{64}$' or coalesce(p_wrapped,'')='' then raise exception 'bad grant'; end if;
  -- codes that were never used
  delete from mcp_grants where user_id=me and token_hash is null and refresh_hash is null and code_expires < now();
  if (select count(*) from mcp_grants where user_id=me) >= 50 then raise exception 'too many connected apps: remove some with MCP in Fournal'; end if;
  if p_kind='oauth' then
    if coalesce(p_challenge,'')='' or coalesce(p_redirect,'')='' then raise exception 'bad grant'; end if;
    insert into mcp_grants(user_id, kind, client_id, client_name, client_host, redirect_uri, can_write, code_hash, code_challenge, code_expires, code_wrapped)
      values (me, 'oauth', left(p_client_id,4000), left(coalesce(p_client_name,''),80), left(coalesce(p_client_host,''),200), left(p_redirect,2000), coalesce(p_write,false),
              p_hash, p_challenge, now()+interval '10 minutes', p_wrapped)
      returning id into gid;
  else
    insert into mcp_grants(user_id, kind, client_name, client_host, can_write, token_hash, token_wrapped, token_expires)
      values (me, 'token', left(coalesce(p_client_name,''),80), '', coalesce(p_write,false), p_hash, p_wrapped, now()+interval '1 year')
      returning id into gid;
  end if;
  return gid;
end $$;

-- the token endpoint, step 1: the wrapped key for a valid code (with its PKCE check) or refresh token
create or replace function public.mcp_take(p_id uuid, p_kind text, p_hash text, p_challenge text, p_client_id text, p_redirect text)
returns text language plpgsql security definer set search_path = public as $$
declare g mcp_grants;
begin
  select * into g from mcp_grants where id=p_id;
  if not found then return null; end if;
  if p_kind='code' then
    if g.code_hash is null or g.code_hash<>p_hash or g.code_expires<now() or g.code_challenge<>p_challenge
       or g.client_id is distinct from p_client_id or g.redirect_uri is distinct from p_redirect then return null; end if;
    return g.code_wrapped;
  elsif p_kind='refresh' then
    if g.refresh_hash is null or g.refresh_hash<>p_hash or g.refresh_expires<now()
       or (p_client_id is not null and g.client_id is distinct from p_client_id) then return null; end if;
    return g.refresh_wrapped;
  end if;
  return null;
end $$;

-- step 2: the code (or old refresh token) is spent; the new access and refresh tokens are stored
create or replace function public.mcp_finish(p_id uuid, p_kind text, p_hash text, p_token_hash text, p_token_wrapped text,
  p_refresh_hash text, p_refresh_wrapped text, p_token_secs integer)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$' or coalesce(p_refresh_hash,'') !~ '^[0-9a-f]{64}$' then return false; end if;
  if p_kind='code' then
    update mcp_grants set code_hash=null, code_challenge=null, code_expires=null, code_wrapped=null,
      token_hash=p_token_hash, token_wrapped=p_token_wrapped, token_expires=now()+make_interval(secs=>least(greatest(p_token_secs,60),86400)),
      refresh_hash=p_refresh_hash, refresh_wrapped=p_refresh_wrapped, refresh_expires=now()+interval '90 days', last_used_at=now()
      where id=p_id and code_hash=p_hash and code_expires>=now();
  elsif p_kind='refresh' then
    update mcp_grants set token_hash=p_token_hash, token_wrapped=p_token_wrapped, token_expires=now()+make_interval(secs=>least(greatest(p_token_secs,60),86400)),
      refresh_hash=p_refresh_hash, refresh_wrapped=p_refresh_wrapped, refresh_expires=now()+interval '90 days', last_used_at=now()
      where id=p_id and refresh_hash=p_hash and refresh_expires>=now();
  else return false; end if;
  return found;
end $$;

-- the grant behind an access token (inner use)
create or replace function public.mcp_who(p_id uuid, p_token_hash text)
returns mcp_grants language sql stable security definer set search_path = public as $$
  select * from mcp_grants where id=p_id and token_hash=p_token_hash and token_expires>now();
$$;
revoke all on function public.mcp_who(uuid, text) from public, anon, authenticated;

-- the MCP server: who the token belongs to, and its wrapped key
create or replace function public.mcp_open(p_id uuid, p_token_hash text)
returns table(wrapped text, can_write boolean) language plpgsql security definer set search_path = public as $$
declare g mcp_grants;
begin
  g := mcp_who(p_id, p_token_hash);
  if g.id is null then return; end if;
  if g.last_used_at is null or g.last_used_at < now()-interval '5 minutes' then update mcp_grants set last_used_at=now() where id=g.id; end if;
  return query select g.token_wrapped, g.can_write;
end $$;

-- the MCP server: rows of the token's owner, in pages of 500 by key.
-- 'entries' = journal days (optionally p_from..p_to); 'shorts' = scratch pages and the
-- folders/to-do rows (never history, pictures or attachments); p_keys picks some rows.
create or replace function public.mcp_rows(p_id uuid, p_token_hash text, p_what text, p_after text default '',
  p_from date default null, p_to date default null, p_keys text[] default null)
returns table(k text, body text, updated_at timestamptz) language plpgsql security definer set search_path = public as $$
declare g mcp_grants;
begin
  g := mcp_who(p_id, p_token_hash);
  if g.id is null then raise exception 'bad token'; end if;
  if p_what='entries' then
    return query select e.day::text, e.body, e.updated_at from entries e
      where e.user_id=g.user_id and e.day::text > coalesce(p_after,'')
        and (p_from is null or e.day>=p_from) and (p_to is null or e.day<=p_to)
        and (p_keys is null or e.day::text = any(p_keys))
      order by e.day limit 500;
  elsif p_what='shorts' then
    return query select s.id, s.body, s.updated_at from shorts s
      where s.user_id=g.user_id and s.id > coalesce(p_after,'')
        and (s.id like 'x%' or s.id in ('zfolders','ztodo'))
        and (p_keys is null or s.id = any(p_keys))
      order by s.id limit 500;
  end if;
end $$;

-- the MCP server: write one scratch page, the folder list or the to-do list (write access only).
-- p_prev = the updated_at it read (null: the row must not exist yet). Returns the new
-- updated_at, or null when someone changed it in between (the server reads again and retries).
create or replace function public.mcp_put(p_id uuid, p_token_hash text, p_key text, p_body text, p_words integer,
  p_created timestamptz, p_prev timestamptz)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare g mcp_grants; at timestamptz := clock_timestamp();
begin
  g := mcp_who(p_id, p_token_hash);
  if g.id is null then raise exception 'bad token'; end if;
  if not g.can_write then raise exception 'read only'; end if;
  if not (p_key ~ '^x[0-9a-z]{6,12}-[^\s/]{0,40}$' or p_key in ('zfolders','ztodo')) or left(coalesce(p_body,''),5)<>'enc1:' then raise exception 'bad row'; end if;
  if length(p_body) > 2000000 then raise exception 'too big'; end if;
  if p_prev is null then
    insert into shorts(user_id, id, body, words, created_at, updated_at)
      values (g.user_id, p_key, p_body, greatest(coalesce(p_words,0),0), coalesce(p_created, at), at)
      on conflict (user_id, id) do nothing;
  else
    update shorts set body=p_body, words=greatest(coalesce(p_words,0),0), updated_at=at
      where user_id=g.user_id and id=p_key and updated_at=p_prev;
  end if;
  if not found then return null; end if;
  return at;
end $$;

revoke all on function public.mcp_grant_new(text,text,text,text,text,text,text,text,boolean) from public, anon;
grant execute on function public.mcp_grant_new(text,text,text,text,text,text,text,text,boolean) to authenticated;
revoke all on function public.mcp_take(uuid,text,text,text,text,text) from public;
revoke all on function public.mcp_finish(uuid,text,text,text,text,text,text,integer) from public;
revoke all on function public.mcp_open(uuid,text) from public;
revoke all on function public.mcp_rows(uuid,text,text,text,date,date,text[]) from public;
revoke all on function public.mcp_put(uuid,text,text,text,integer,timestamptz,timestamptz) from public;
grant execute on function public.mcp_take(uuid,text,text,text,text,text) to anon, authenticated;
grant execute on function public.mcp_finish(uuid,text,text,text,text,text,text,integer) to anon, authenticated;
grant execute on function public.mcp_open(uuid,text) to anon, authenticated;
grant execute on function public.mcp_rows(uuid,text,text,text,date,date,text[]) to anon, authenticated;
grant execute on function public.mcp_put(uuid,text,text,text,integer,timestamptz,timestamptz) to anon, authenticated;

notify pgrst, 'reload schema';
