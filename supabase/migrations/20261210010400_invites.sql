-- Invite links. Only the SHA-256 hash of the token is stored, so a database leak gives no working
-- links. A link expires after 7 days and the admin can revoke it. Creating and redeeming links
-- through functions (token generation, joining the family) is #8; this is only the table.

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  token_hash bytea not null constraint invites_token_hash_sha256 check (octet_length(token_hash) = 32),
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint invites_token_hash_key unique (token_hash),
  constraint invites_expires_within_7_days check (expires_at <= created_at + interval '7 days')
);

comment on table public.invites is 'Invite links of a family: hashed token, 7-day expiry, revocable.';
comment on column public.invites.token_hash is 'SHA-256 of the token in the link; the token itself is never stored.';

create index if not exists invites_family_id_idx on public.invites (family_id);
-- Audit foreign keys to auth.users: indexed so deleting a user does not scan the table.
create index if not exists invites_created_by_idx on public.invites (created_by);
create index if not exists invites_updated_by_idx on public.invites (updated_by);

drop trigger if exists set_audit_columns on public.invites;
create trigger set_audit_columns
  before insert or update on public.invites
  for each row execute function public.set_audit_columns();

-- Revoking is final and stamped by the server: setting revoked_at stores now() (no future or past
-- time), and once set it can neither change nor be cleared (no un-revoking a link).
create or replace function public.set_invite_revoked_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.revoked_at is not null then
    if new.revoked_at is distinct from old.revoked_at then
      raise exception 'A revoked invite cannot be changed back' using errcode = '22023';
    end if;
  elsif new.revoked_at is not null then
    new.revoked_at := now();
  end if;
  return new;
end;
$$;

comment on function public.set_invite_revoked_at() is 'Trigger: stamps revoked_at with now() and makes revoking final.';

revoke execute on function public.set_invite_revoked_at() from public;

drop trigger if exists set_invite_revoked_at on public.invites;
create trigger set_invite_revoked_at
  before update on public.invites
  for each row execute function public.set_invite_revoked_at();

-- RLS: only the family admin sees, creates and revokes invites.

alter table public.invites enable row level security;

drop policy if exists invites_select_admin on public.invites;
create policy invites_select_admin on public.invites
  for select to authenticated
  using (public.is_family_admin(family_id));

drop policy if exists invites_insert_admin on public.invites;
create policy invites_insert_admin on public.invites
  for insert to authenticated
  with check (public.is_family_admin(family_id));

drop policy if exists invites_update_admin on public.invites;
create policy invites_update_admin on public.invites
  for update to authenticated
  using (public.is_family_admin(family_id))
  with check (public.is_family_admin(family_id));

-- Grants. The admin can only revoke an invite, not change its token or expiry.

grant select on public.invites to authenticated;
grant insert (id, family_id, token_hash, expires_at) on public.invites to authenticated;
grant update (revoked_at) on public.invites to authenticated;

grant select, insert, update, delete on public.invites to service_role;
