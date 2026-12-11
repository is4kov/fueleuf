-- Saving a car together with its fuels (#9). A car without a fuel would be useless (fuel expenses
-- point to one of its fuels), and two separate API calls could leave one behind. These functions
-- run as the caller (security invoker), so the RLS rules of vehicles and vehicle_fuel_types still
-- decide: only the family admin adds or edits cars. Archiving stays a plain UPDATE of is_archived.

-- Refuses an empty fuel list or an unknown fuel key (22023, told apart by the hint). Internal helper.
create or replace function public.check_vehicle_fuel_types(p_fuel_types text[])
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if coalesce(cardinality(p_fuel_types), 0) = 0 then
    raise exception 'A car needs at least one fuel'
      using errcode = '22023', hint = 'vehicle_without_fuel';
  end if;

  if exists (
    select 1
    from unnest(p_fuel_types) as f (key)
    where not exists (select 1 from public.fuel_types t where t.key = f.key)
  ) then
    -- E.g. the app's cached fuel list is older than a migration; the hint tells the two apart.
    raise exception 'Unknown fuel type' using errcode = '22023', hint = 'unknown_fuel_type';
  end if;
end;
$$;

comment on function public.check_vehicle_fuel_types(text[]) is
  'Internal: refuses an empty fuel list or an unknown fuel key (22023).';

create or replace function public.create_vehicle(
  p_family_id uuid,
  p_name text,
  p_make text,
  p_model text,
  p_year integer,
  p_plate text,
  p_initial_odometer_km integer,
  p_fuel_types text[]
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

  return v_id;
end;
$$;

comment on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[]) is
  'The family admin adds a car with at least one fuel, in one transaction; returns its id. 22023: no or unknown fuel; 42501: not the admin.';

create or replace function public.update_vehicle(
  p_vehicle_id uuid,
  p_name text,
  p_make text,
  p_model text,
  p_year integer,
  p_plate text,
  p_initial_odometer_km integer,
  p_fuel_types text[]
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
end;
$$;

comment on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[]) is
  'The family admin edits a car and sets its fuels, in one transaction. 22023: no or unknown fuel; 42501: not the admin; 23503: a removed fuel is used by an expense.';

revoke execute on function public.check_vehicle_fuel_types(text[]) from public;
revoke execute on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[]) from public;
revoke execute on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[]) from public;
grant execute on function public.check_vehicle_fuel_types(text[]) to authenticated, service_role;
grant execute on function public.create_vehicle(uuid, text, text, text, integer, text, integer, text[]) to authenticated, service_role;
grant execute on function public.update_vehicle(uuid, text, text, text, integer, text, integer, text[]) to authenticated, service_role;
