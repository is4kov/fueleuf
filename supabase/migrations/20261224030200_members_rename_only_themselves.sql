-- Everyone changes only their own name (#106). Until now the admin could also rename other members
-- through the API; the admin keeps activating and deactivating them. As before, the trigger checks
-- API callers only (`authenticated`): accept_invite() runs as its owner and brings back a former
-- member under the name they type, and scripts may change any row.

create or replace function public.check_family_member_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if new.is_active is distinct from old.is_active
    and not public.is_family_admin(old.family_id) then
    raise exception 'Only the family admin can activate or deactivate members'
      using errcode = '42501';
  end if;
  if new.display_name is distinct from old.display_name
    and old.user_id is distinct from (select auth.uid()) then
    raise exception 'Members can only change their own name'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.check_family_member_update() is
  'Trigger: through the API only the family admin changes is_active, and everyone changes only their own name.';
