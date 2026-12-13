-- Access password gate (#29). FueLeuf is private: a new account is made only with the access
-- password the owner hands out, or with a working family invite link. Supabase Auth calls
-- before_user_created_hook() before it creates any user from the app (sign-in code, sign-up,
-- generated links); accounts made with the secret key (admin API) do not pass through it.
-- The app sends the typed password (`access_password`) and the invite token (`invite_token`) as
-- user metadata with the code request; strip_access_metadata() removes both from the account and
-- its identity whenever they are written, so neither is ever stored. With no password set, only invite links let anyone in.

create extension if not exists pgcrypto with schema extensions;

-- One row at most: the bcrypt hash of the current access password. RLS on and no policies or
-- grants: only security definer functions read or write it.
create table if not exists public.access_password (
  id boolean primary key default true constraint access_password_single_row check (id),
  password_hash text not null,
  updated_at timestamptz not null default now()
);

comment on table public.access_password is
  'The bcrypt hash of the access password that new accounts need (one row at most). Not readable through the API.';

alter table public.access_password enable row level security;
revoke all on public.access_password from anon, authenticated, service_role;

-- The owner sets or changes the password in the SQL editor:
--   select public.set_access_password('<new password>');   -- 12+ characters
-- Existing accounts are not affected.
create or replace function public.set_access_password(p_password text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- At least 12 characters, so guessing it through the sign-in form is impractical. No spaces at
  -- the ends: the app trims what people type, so such a password could never be entered.
  if p_password is null or length(p_password) < 12 then
    raise exception 'access_password_invalid'
      using errcode = '22023', hint = 'access_password_too_short';
  end if;
  if p_password <> btrim(p_password) then
    raise exception 'access_password_invalid'
      using errcode = '22023', hint = 'access_password_edge_spaces';
  end if;
  insert into public.access_password (id, password_hash, updated_at)
  values (true, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now())
  on conflict (id) do update
    set password_hash = excluded.password_hash, updated_at = excluded.updated_at;
end;
$$;

comment on function public.set_access_password(text) is
  'Sets or changes the access password for new accounts (stored as a bcrypt hash). Owner only: SQL editor or secret key.';

revoke execute on function public.set_access_password(text) from public, anon, authenticated;
grant execute on function public.set_access_password(text) to service_role;

-- The Auth hook. Returns '{}' to allow, or an error whose message is a stable key the app maps
-- to its own text: access_password_required (nothing typed) or access_password_wrong.
create or replace function public.before_user_created_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb := coalesce(event -> 'user' -> 'user_metadata', '{}'::jsonb);
  v_token text := nullif(v_metadata ->> 'invite_token', '');
  v_password text := nullif(v_metadata ->> 'access_password', '');
  v_hash text;
begin
  if v_token is not null and exists (
    select 1
    from public.invites i
    where i.token_hash = public.invite_token_hash(v_token)
      and not i.is_used_up
      and i.revoked_at is null
      and i.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;

  if v_password is null then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'access_password_required')
    );
  end if;

  select a.password_hash into v_hash from public.access_password a;
  if v_hash is null or extensions.crypt(v_password, v_hash) <> v_hash then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'access_password_wrong')
    );
  end if;

  return '{}'::jsonb;
end;
$$;

comment on function public.before_user_created_hook(jsonb) is
  'Auth hook (before user created): allows a new account with a working invite token or the right access password.';

revoke execute on function public.before_user_created_hook(jsonb) from public, anon, authenticated;
grant execute on function public.before_user_created_hook(jsonb) to supabase_auth_admin;

-- Never keep the typed password or the invite token. Auth copies the metadata into the account
-- (auth.users.raw_user_meta_data, again in a later update) and into its email identity
-- (auth.identities.identity_data), so the trigger cleans both tables on every write.
create or replace function public.strip_access_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_table_name = 'identities' then
    if new.identity_data ?| array['access_password', 'invite_token'] then
      new.identity_data := new.identity_data - 'access_password' - 'invite_token';
    end if;
  elsif new.raw_user_meta_data ?| array['access_password', 'invite_token'] then
    new.raw_user_meta_data := new.raw_user_meta_data - 'access_password' - 'invite_token';
  end if;
  return new;
end;
$$;

comment on function public.strip_access_metadata() is
  'Trigger: removes access_password and invite_token from an account''s metadata and identity data, so neither is stored.';

revoke execute on function public.strip_access_metadata() from public, anon, authenticated;

drop trigger if exists strip_access_metadata on auth.users;
create trigger strip_access_metadata
  before insert or update of raw_user_meta_data on auth.users
  for each row execute function public.strip_access_metadata();

drop trigger if exists strip_access_metadata on auth.identities;
create trigger strip_access_metadata
  before insert or update of identity_data on auth.identities
  for each row execute function public.strip_access_metadata();
