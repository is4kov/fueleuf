-- Review fixes for car drivers (#65):
-- 1. Removing a member who was the last driver of an active car left it with no driver. Such a car
--    now gets every active member, like a new car, so an active car always has a driver.
-- 2. Archived cars are left alone however rows are written: the API cannot link a driver to one.

create or replace function public.sync_vehicle_drivers_for_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    insert into public.vehicle_drivers (vehicle_id, family_id, member_id)
    select v.id, v.family_id, new.id
    from public.vehicles v
    where v.family_id = new.family_id and not v.is_archived
    on conflict (vehicle_id, member_id) do nothing;
  elsif tg_op = 'UPDATE' and old.is_active and not new.is_active then
    delete from public.vehicle_drivers d where d.member_id = new.id;

    -- An active car that lost its last driver gets every active member.
    insert into public.vehicle_drivers (vehicle_id, family_id, member_id)
    select v.id, v.family_id, m.id
    from public.vehicles v
    join public.family_members m on m.family_id = v.family_id and m.is_active
    where v.family_id = new.family_id
      and not v.is_archived
      and not exists (
        select 1
        from public.vehicle_drivers d
        join public.family_members dm on dm.id = d.member_id and dm.is_active
        where d.vehicle_id = v.id
      )
    on conflict (vehicle_id, member_id) do nothing;
  end if;
  return null;
end;
$$;

comment on function public.sync_vehicle_drivers_for_member() is
  'Trigger: a member who joins or comes back drives every active car; a removed member loses their car links, and an active car left without a driver gets every active member.';

revoke execute on function public.sync_vehicle_drivers_for_member() from public;

drop policy if exists vehicle_drivers_insert_admin on public.vehicle_drivers;
create policy vehicle_drivers_insert_admin on public.vehicle_drivers
  for insert to authenticated
  with check (
    public.is_family_admin(family_id)
    and exists (
      select 1
      from public.family_members m
      where m.id = member_id and m.family_id = vehicle_drivers.family_id and m.is_active
    )
    and exists (
      select 1
      from public.vehicles v
      where v.id = vehicle_id and v.family_id = vehicle_drivers.family_id and not v.is_archived
    )
  );
