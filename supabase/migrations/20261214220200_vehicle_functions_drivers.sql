-- create_vehicle() and update_vehicle() also save the car's drivers (#65), in the same transaction
-- as the car and its fuels. The new last argument defaults to null, so callers that do not send it
-- keep working: create_vehicle() then gives the car every active member (trigger), and
-- update_vehicle() leaves the drivers as they are. The old 8-argument versions are dropped so that
-- a call without the drivers is not ambiguous.

-- Refuses an empty driver list (22023 vehicle_without_driver) or anyone who is not an active
-- member of the family (22023 unknown_driver). Internal helper.
create or replace function public.check_vehicle_drivers(p_family_id uuid, p_member_ids uuid[])
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if coalesce(cardinality(p_member_ids), 0) = 0 then
    raise exception 'A car needs at least one driver'
      using errcode = '22023', hint = 'vehicle_without_driver';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as d (id)
    where not exists (
      select 1
      from public.family_members m
      where m.id = d.id and m.family_id = p_family_id and m.is_active
    )
  ) then
    -- E.g. the member was removed while the form was open.
    raise exception 'Not an active member of the family' using errcode = '22023', hint = 'unknown_driver';
  end if;
end;
$$;

comment on function public.check_vehicle_drivers(uuid, uuid[]) is
  'Internal: refuses an empty driver list or anyone who is not an active member of the family (22023).';

-- Replaces the car's drivers with the list. Internal helper; RLS still decides (admin only).
create or replace function public.set_vehicle_drivers(
  p_vehicle_id uuid,
  p_family_id uuid,
  p_member_ids uuid[]
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  perform public.check_vehicle_drivers(p_family_id, p_member_ids);

  delete from public.vehicle_drivers d
  where d.vehicle_id = p_vehicle_id
    and not (d.member_id = any (p_member_ids));

  insert into public.vehicle_drivers (vehicle_id, family_id, member_id)
  select distinct p_vehicle_id, p_family_id, d.id
  from unnest(p_member_ids) as d (id)
  on conflict (vehicle_id, member_id) do nothing;
end;
$$;

comment on function public.set_vehicle_drivers(uuid, uuid, uuid[]) is
  'Internal: replaces the drivers of a car with the list. 22023: empty list or not an active member.';

drop function if exists public.create_vehicle(uuid, text, text, text, integer, text, integer, text[]);
drop function if exists public.update_vehicle(uuid, text, text, text, integer, text, integer, text[]);

create or replace function public.create_vehicle(
  p_family_id uuid,
  p_name text,
  p_make text,
  p_model text,
  p_year integer,
  p_plate text,
  p_initial_odometer_km integer,
  p_fuel_types text[],
  p_driver_member_ids uuid[] default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.check_vehicle_fuel_types(p_fuel_types);

  -- RLS refuses another family or a non-admin (42501); table checks refuse bad values (23514).
  -- The insert trigger makes every active member a driver.
  insert into public.vehicles (family_id, name, make, model, year, plate, initial_odometer_km)
  values (
    p_family_id,
    btrim(p_name),
    nullif(btrim(p_make), ''),
    nullif(btrim(p_model), ''),
    p_year,
    nullif(btrim(p_plate), ''),
    coalesce(p_initial_odometer_km, 0)
  )
  returning id into v_id;

  insert into public.vehicle_fuel_types (vehicle_id, family_id, fuel_type)
  select distinct v_id, p_family_id, f.key
  from unnest(p_fuel_types) as f (key);

  if p_driver_member_ids is not null then
    perform public.set_vehicle_drivers(v_id, p_family_id, p_driver_member_ids);
  end if;

  return v_id;
end;
$$;

comment on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) is
  'The family admin adds a car with at least one fuel and its drivers (null: every active member), in one transaction; returns its id. 22023: no or unknown fuel, no driver or not an active member; 42501: not the admin.';

create or replace function public.update_vehicle(
  p_vehicle_id uuid,
  p_name text,
  p_make text,
  p_model text,
  p_year integer,
  p_plate text,
  p_initial_odometer_km integer,
  p_fuel_types text[],
  p_driver_member_ids uuid[] default null
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_family_id uuid;
begin
  perform public.check_vehicle_fuel_types(p_fuel_types);

  update public.vehicles v
  set
    name = btrim(p_name),
    make = nullif(btrim(p_make), ''),
    model = nullif(btrim(p_model), ''),
    year = p_year,
    plate = nullif(btrim(p_plate), ''),
    initial_odometer_km = coalesce(p_initial_odometer_km, 0)
  where v.id = p_vehicle_id
  returning v.family_id into v_family_id;

  -- RLS skips the row of a non-admin or another family without an error.
  if v_family_id is null then
    raise exception 'Only the family admin can edit this car' using errcode = '42501';
  end if;

  -- A fuel that an expense uses cannot be removed (foreign key, 23503).
  delete from public.vehicle_fuel_types vf
  where vf.vehicle_id = p_vehicle_id
    and not (vf.fuel_type = any (p_fuel_types));

  insert into public.vehicle_fuel_types (vehicle_id, family_id, fuel_type)
  select distinct p_vehicle_id, v_family_id, f.key
  from unnest(p_fuel_types) as f (key)
  on conflict (vehicle_id, fuel_type) do nothing;

  if p_driver_member_ids is not null then
    perform public.set_vehicle_drivers(p_vehicle_id, v_family_id, p_driver_member_ids);
  end if;
end;
$$;

comment on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) is
  'The family admin edits a car, sets its fuels and (unless null) its drivers, in one transaction. 22023: no or unknown fuel, no driver or not an active member; 42501: not the admin; 23503: a removed fuel is used by an expense.';

revoke execute on function public.check_vehicle_drivers(uuid, uuid[]) from public;
revoke execute on function public.set_vehicle_drivers(uuid, uuid, uuid[]) from public;
revoke execute on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) from public;
revoke execute on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) from public;
grant execute on function public.check_vehicle_drivers(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.set_vehicle_drivers(uuid, uuid, uuid[]) to authenticated, service_role;
grant execute on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) to authenticated, service_role;
grant execute on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[], uuid[]) to authenticated, service_role;
