-- Invite functions (#8). The admin creates a link with create_invite(); the person who opens it
-- checks it with get_invite() and joins with accept_invite(). The token exists only in the link:
-- the table keeps its SHA-256, so the functions hash what they are given and look that up.
-- All three are security definer: the API cannot insert invites or family members itself.

create extension if not exists pgcrypto with schema extensions;

-- Re-activating a member who comes back through an invite happens inside accept_invite(), which
-- runs as its owner. The trigger now refuses (de)activation only for API callers (`authenticated`)
-- who are not the admin, instead of for anyone with a JWT, so that function can do it.
create or replace function public.check_family_member_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active
    and current_user = 'authenticated'
    and not public.is_family_admin(old.family_id) then
    raise exception 'Only the family admin can activate or deactivate members'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.check_family_member_update() is
  'Trigger: through the API only the family admin changes is_active; members may only rename themselves.';

-- The SHA-256 of a link token, as stored in invites.token_hash.
create or replace function public.invite_token_hash(p_token text)
returns bytea
language sql
immutable
strict
set search_path = ''
as $$
  select sha256(convert_to(p_token, 'UTF8'));
$$;

comment on function public.invite_token_hash(text) is 'SHA-256 of an invite token (internal helper).';

revoke execute on function public.invite_token_hash(text) from public;

create or replace function public.create_invite(p_family_id uuid)
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- 32 random bytes, base64url without padding: 43 characters that are safe in a URL.
  v_token text := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
begin
  if not public.is_family_admin(p_family_id) then
    raise exception 'Only the family admin can invite' using errcode = '42501';
  end if;

  return query
  insert into public.invites as i (family_id, token_hash)
  values (p_family_id, public.invite_token_hash(v_token))
  returning i.id, v_token, i.expires_at;
end;
$$;

comment on function public.create_invite(uuid) is
  'The family admin creates an invite link (max_uses default, 1 for now) that works for 1 day; returns its id, the token (only this once) and the expiry.';

-- What the person who opened a link sees before joining: whether the link still works and, only
-- for a working link, the family name (an old forwarded link reveals nothing). No row for an
-- unknown token. Only for signed-in users: the app signs them in first.
create or replace function public.get_invite(p_token text)
returns table (family_name text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select case when s.status = 'valid' then f.name end, s.status
  from public.invites i
  join public.families f on f.id = i.family_id
  cross join lateral (
    select case
      when i.is_used_up then 'used'
      when i.revoked_at is not null then 'revoked'
      when i.expires_at <= now() then 'expired'
      else 'valid'
    end as status
  ) s
  where i.token_hash = public.invite_token_hash(p_token);
$$;

comment on function public.get_invite(text) is
  'Status (valid, used, revoked, expired) of an invite link, and the family name for a valid one; no row if unknown.';

create or replace function public.accept_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_invite public.invites%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in to join a family' using errcode = '42501';
  end if;

  -- Lock the invite: two people opening the same link at once cannot both take its last use.
  select * into v_invite
  from public.invites i
  where i.token_hash = public.invite_token_hash(p_token)
  for update;

  if not found
    or v_invite.is_used_up
    or v_invite.revoked_at is not null
    or v_invite.expires_at <= now() then
    raise exception 'This invite link does not work any more' using errcode = '22023';
  end if;

  -- One family per person for now; the unique index family_members_one_active_family_idx backs
  -- this up when two joins of the same person race.
  if exists (
    select 1 from public.family_members m where m.user_id = v_user_id and m.is_active
  ) then
    raise exception 'Already a member of a family' using errcode = '23505';
  end if;

  -- A former member of this family comes back on their old row, so their history stays theirs.
  -- Length checks on the table reject an empty or too long name (23514).
  update public.family_members m
  set is_active = true, display_name = btrim(p_display_name), invite_id = v_invite.id
  where m.family_id = v_invite.family_id and m.user_id = v_user_id;

  if not found then
    insert into public.family_members (family_id, user_id, display_name, role, invite_id)
    values (v_invite.family_id, v_user_id, btrim(p_display_name), 'member', v_invite.id);
  end if;

  update public.invites
  set use_count = use_count + 1
  where id = v_invite.id;

  return v_invite.family_id;
end;
$$;

comment on function public.accept_invite(text, text) is
  'Joins the caller to the family of a working invite link and counts the use. 22023: link unusable; 23505: already in a family.';

revoke execute on function public.create_invite(uuid) from public;
revoke execute on function public.get_invite(text) from public;
revoke execute on function public.accept_invite(text, text) from public;
grant execute on function public.create_invite(uuid) to authenticated, service_role;
grant execute on function public.get_invite(text) to authenticated, service_role;
grant execute on function public.accept_invite(text, text) to authenticated, service_role;
