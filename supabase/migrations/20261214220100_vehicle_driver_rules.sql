-- Rules that keep car drivers (#65) up to date without the app having to remember them:
-- 1. A new car, or an archived car brought back with no drivers, gets every active member.
-- 2. A member who joins (or comes back through a new invite) drives every active car. #66 will let
--    the admin choose the cars on the invite instead.
-- 3. A removed (deactivated) member loses their links; their expenses are not touched.
-- 4. An active car keeps at least one driver when the admin unticks people (checked at commit).
-- The trigger functions are security definer: they write links whoever caused the change
-- (e.g. accept_invite() for a new member), and only within the row's own family.

create or replace function public.add_vehicle_drivers_for_car()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Only an archived car brought back, and only when it has no active driver.
    if not (old.is_archived and not new.is_archived) then
      return null;
    end if;
    if exists (
      select 1
      from public.vehicle_drivers d
      join public.family_members m on m.id = d.member_id and m.is_active
      where d.vehicle_id = new.id
    ) then
      return null;
    end if;
  elsif new.is_archived then
    return null;
  end if;

  insert into public.vehicle_drivers (vehicle_id, family_id, member_id)
  select new.id, new.family_id, m.id
  from public.family_members m
  where m.family_id = new.family_id and m.is_active
  on conflict (vehicle_id, member_id) do nothing;
  return null;
end;
$$;

comment on function public.add_vehicle_drivers_for_car() is
  'Trigger: a new active car, or an archived car brought back without drivers, gets every active member as a driver.';

drop trigger if exists vehicles_add_drivers on public.vehicles;
create trigger vehicles_add_drivers
  after insert or update of is_archived on public.vehicles
  for each row execute function public.add_vehicle_drivers_for_car();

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
  end if;
  return null;
end;
$$;

comment on function public.sync_vehicle_drivers_for_member() is
  'Trigger: a member who joins or comes back drives every active car; a removed member loses their car links.';

drop trigger if exists family_members_sync_vehicle_drivers on public.family_members;
create trigger family_members_sync_vehicle_drivers
  after insert or update of is_active on public.family_members
  for each row execute function public.sync_vehicle_drivers_for_member();

create or replace function public.check_vehicle_has_driver()
returns trigger
language plpgsql
-- Definer: the check must see every link of the car, whatever the caller's RLS shows.
security definer
set search_path = ''
as $$
begin
  -- Skipped when the car is gone or archived, and when the link went because its member was
  -- removed from the family: removing a member is never blocked.
  if exists (
      select 1 from public.vehicles v where v.id = old.vehicle_id and not v.is_archived
    )
    and exists (
      select 1 from public.family_members m where m.id = old.member_id and m.is_active
    )
    and not exists (
      select 1
      from public.vehicle_drivers d
      join public.family_members m on m.id = d.member_id and m.is_active
      where d.vehicle_id = old.vehicle_id
    ) then
    raise exception 'A car needs at least one driver'
      using errcode = '22023', hint = 'vehicle_without_driver';
  end if;
  return null;
end;
$$;

comment on function public.check_vehicle_has_driver() is
  'Constraint trigger: at commit, an active car whose driver was unticked must still have an active driver (22023).';

drop trigger if exists vehicle_drivers_keep_one on public.vehicle_drivers;
create constraint trigger vehicle_drivers_keep_one
  after delete on public.vehicle_drivers
  deferrable initially deferred
  for each row execute function public.check_vehicle_has_driver();

revoke execute on function public.add_vehicle_drivers_for_car() from public;
revoke execute on function public.sync_vehicle_drivers_for_member() from public;
revoke execute on function public.check_vehicle_has_driver() from public;
