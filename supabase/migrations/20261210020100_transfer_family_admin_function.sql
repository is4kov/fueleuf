-- Handing over the admin role (#7). The role column is not writable through the API, so the admin
-- passes it to another active member with an account through this function. Both rows change in
-- one transaction: the family always has exactly one admin.

create or replace function public.transfer_family_admin(p_member_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_target public.family_members%rowtype;
  v_admin_id uuid;
begin
  select * into v_target
  from public.family_members m
  where m.id = p_member_id;

  -- Lock the caller's own admin row first. A second handover started at the same time waits here,
  -- then finds the caller is no longer the admin. Same answer for "no such member" and "not your
  -- family", so ids of other families leak nothing.
  if found then
    select m.id into v_admin_id
    from public.family_members m
    where m.family_id = v_target.family_id
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
      and m.is_active
    for update;
  end if;

  if v_admin_id is null then
    raise exception 'Only the family admin can hand over the admin role' using errcode = '42501';
  end if;

  -- Re-read the target under a lock, now that no other handover can run in this family.
  select * into v_target
  from public.family_members m
  where m.id = p_member_id
  for update;

  if v_target.role = 'admin' or not v_target.is_active or v_target.user_id is null then
    raise exception 'The new admin must be another active member with an account'
      using errcode = '22023';
  end if;

  -- Demote first: the unique index allows only one admin row per family at any moment.
  update public.family_members
  set role = 'member'
  where id = v_admin_id;

  update public.family_members
  set role = 'admin'
  where id = v_target.id;
end;
$$;

comment on function public.transfer_family_admin(uuid) is
  'The family admin hands the admin role to another active member with an account.';

revoke execute on function public.transfer_family_admin(uuid) from public;
grant execute on function public.transfer_family_admin(uuid) to authenticated, service_role;
