-- Password screen before sign-in (#63). A signed-out visitor enters the access password first;
-- check_access_password() tells the app whether it is right, and nothing else. It is callable
-- signed out, so wrong tries are limited per IP address: after 10 within 15 minutes, that address
-- gets no answer at all (right or wrong) until they age out. There is no total limit, so nobody
-- can lock the whole family out from many addresses. New accounts are still checked by
-- before_user_created_hook() (#29), which this limit does not count (Auth's own rate limits
-- apply there); for existing members this screen is in the app only.

-- Explicit, as local Supabase grants it for Auth hooks; the hosted project has it already, so the
-- drift check matches again.
grant usage on schema public to supabase_auth_admin;

-- Wrong tries of the last 15 minutes. RLS on, no API grants: only check_access_password() uses
-- it; service_role may read and clear it (test setup, or to lift a limit by hand).
create table if not exists public.access_password_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  attempted_at timestamptz not null default now()
);

comment on table public.access_password_attempts is
  'Wrong access password tries of the last 15 minutes, per IP address, for the try limit of check_access_password(). Not readable through the API.';

create index if not exists access_password_attempts_ip_time_idx
  on public.access_password_attempts (ip, attempted_at);
create index if not exists access_password_attempts_time_idx
  on public.access_password_attempts (attempted_at);

alter table public.access_password_attempts enable row level security;
revoke all on public.access_password_attempts from anon, authenticated, service_role;
grant select, delete on public.access_password_attempts to service_role;

create or replace function public.check_access_password(p_password text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window constant interval := interval '15 minutes';
  v_headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  -- The client address as the API gateway reports it; the last x-forwarded-for entry is the one
  -- the gateway added. Without either (e.g. SQL editor), all such calls share one bucket.
  v_ip text := coalesce(
    nullif(v_headers ->> 'cf-connecting-ip', ''),
    nullif(btrim(split_part(v_headers ->> 'x-forwarded-for', ',', -1)), ''),
    'unknown'
  );
  v_hash text;
  v_is_right boolean;
begin
  -- One caller per address at a time, so parallel requests cannot pass the limit.
  perform pg_advisory_xact_lock(hashtext('check_access_password'), hashtext(v_ip));

  delete from public.access_password_attempts where attempted_at < now() - v_window;

  if (select count(*) from public.access_password_attempts a where a.ip = v_ip) >= 10 then
    raise exception 'access_password_invalid'
      using errcode = '22023', hint = 'access_password_too_many_tries';
  end if;

  -- Always one bcrypt run, against a throwaway hash when no password is set, so the answer takes
  -- about the same time either way and does not tell whether a password exists.
  select a.password_hash into v_hash from public.access_password a;
  v_is_right := v_hash is not null and p_password is not null
    and extensions.crypt(p_password, v_hash) = v_hash;
  if v_hash is null then
    perform extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf', 10));
  end if;

  if v_is_right then
    return true;
  end if;

  insert into public.access_password_attempts (ip) values (v_ip);
  return false;
end;
$$;

comment on function public.check_access_password(text) is
  'True when the access password is right. Callable signed out; after 10 wrong tries from one IP within 15 minutes that IP gets 22023, hint access_password_too_many_tries.';

revoke execute on function public.check_access_password(text) from public;
grant execute on function public.check_access_password(text) to anon, authenticated, service_role;
