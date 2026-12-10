-- Families and their members: the root of all access rules.
-- A family has exactly one admin; members are deactivated, never deleted, so history keeps its driver.
-- Families and members are created by functions in #7 (create family) and #8 (join by invite), so
-- API roles get no INSERT here. Handing over the admin role is a function in #7 too.

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null constraint families_name_length check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.families is 'A family: the owner of cars, members, expenses and invites.';

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  -- Null only if the auth user is removed; the member row stays for the history.
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null
    constraint family_members_display_name_length check (char_length(btrim(display_name)) between 1 and 50),
  role text not null default 'member' constraint family_members_role check (role in ('admin', 'member')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint family_members_admin_is_active check (role <> 'admin' or is_active),
  -- The admin keeps a user: deleting the admin's auth user fails until the role is handed over (#7),
  -- so a family is never left without a working admin.
  constraint family_members_admin_has_user check (role <> 'admin' or user_id is not null),
  constraint family_members_family_user_key unique (family_id, user_id),
  -- Target of composite foreign keys that keep a driver inside the expense's family.
  constraint family_members_family_id_id_key unique (family_id, id)
);

comment on table public.family_members is 'People in a family. Deactivated, never deleted.';
comment on column public.family_members.display_name is 'Name the member chose, shown in the app.';

-- Exactly one admin per family (the "at least one" part is kept by the functions in #7).
create unique index if not exists family_members_one_admin_idx
  on public.family_members (family_id)
  where role = 'admin';

create index if not exists family_members_user_id_idx on public.family_members (user_id);

-- Audit foreign keys to auth.users: indexed so deleting a user does not scan the tables.
create index if not exists families_created_by_idx on public.families (created_by);
create index if not exists families_updated_by_idx on public.families (updated_by);
create index if not exists family_members_created_by_idx on public.family_members (created_by);
create index if not exists family_members_updated_by_idx on public.family_members (updated_by);

drop trigger if exists set_audit_columns on public.families;
create trigger set_audit_columns
  before insert or update on public.families
  for each row execute function public.set_audit_columns();

drop trigger if exists set_audit_columns on public.family_members;
create trigger set_audit_columns
  before insert or update on public.family_members
  for each row execute function public.set_audit_columns();

-- Access helpers used by the RLS policies of every family table. SECURITY DEFINER so they can read
-- family_members without going through its own policies (no recursion); they only answer yes/no.

create or replace function public.is_family_member(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.family_members m
    where m.family_id = p_family_id
      and m.user_id = (select auth.uid())
      and m.is_active
  );
$$;

comment on function public.is_family_member(uuid) is 'True when the current user is an active member of the family.';

create or replace function public.is_family_admin(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.family_members m
    where m.family_id = p_family_id
      and m.user_id = (select auth.uid())
      and m.is_active
      and m.role = 'admin'
  );
$$;

comment on function public.is_family_admin(uuid) is 'True when the current user is the active admin of the family.';

revoke execute on function public.is_family_member(uuid) from public;
revoke execute on function public.is_family_admin(uuid) from public;
grant execute on function public.is_family_member(uuid) to authenticated, service_role;
grant execute on function public.is_family_admin(uuid) to authenticated, service_role;

-- RLS: members see their own family; only the admin renames it or manages members; a member may
-- change their own display name.

alter table public.families enable row level security;
alter table public.family_members enable row level security;

drop policy if exists families_select_member on public.families;
create policy families_select_member on public.families
  for select to authenticated
  using (public.is_family_member(id));

drop policy if exists families_update_admin on public.families;
create policy families_update_admin on public.families
  for update to authenticated
  using (public.is_family_admin(id))
  with check (public.is_family_admin(id));

drop policy if exists family_members_select_member on public.family_members;
create policy family_members_select_member on public.family_members
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists family_members_update_admin on public.family_members;
create policy family_members_update_admin on public.family_members
  for update to authenticated
  using (public.is_family_admin(family_id))
  with check (public.is_family_admin(family_id));

-- An active member edits their own row; the trigger below limits that to display_name.
drop policy if exists family_members_update_self on public.family_members;
create policy family_members_update_self on public.family_members
  for update to authenticated
  using (user_id = (select auth.uid()) and is_active)
  with check (user_id = (select auth.uid()) and is_active);

-- Column grants cannot differ per policy: only the admin may change is_active, so a member editing
-- their own name cannot (de)activate anyone. The service role and postgres (no auth.uid()) may.
create or replace function public.check_family_member_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active
    and (select auth.uid()) is not null
    and not public.is_family_admin(old.family_id) then
    raise exception 'Only the family admin can activate or deactivate members'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.check_family_member_update() is
  'Trigger: only the family admin changes is_active; members may only rename themselves.';

revoke execute on function public.check_family_member_update() from public;

drop trigger if exists check_family_member_update on public.family_members;
create trigger check_family_member_update
  before update on public.family_members
  for each row execute function public.check_family_member_update();

-- Grants. Column lists keep ids, family links, roles and audit columns out of the API's reach:
-- the role only changes through the admin handover function (#7).

grant select on public.families to authenticated;
grant update (name) on public.families to authenticated;
grant select on public.family_members to authenticated;
grant update (display_name, is_active) on public.family_members to authenticated;

grant select, insert, update, delete on public.families to service_role;
grant select, insert, update, delete on public.family_members to service_role;
