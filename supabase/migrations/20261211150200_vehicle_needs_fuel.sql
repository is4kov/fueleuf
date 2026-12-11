-- Every car takes at least one fuel (#9), also when the API writes the tables directly instead of
-- through create_vehicle() / update_vehicle(): the admin still has INSERT on vehicles and
-- INSERT/DELETE on vehicle_fuel_types. The check runs at commit (deferred constraint triggers), so
-- a car and its fuels can be written by several statements of one transaction.

create or replace function public.check_vehicle_has_fuel()
returns trigger
language plpgsql
-- Definer: the check must see every fuel row of the car, whatever the caller's RLS shows.
security definer
set search_path = ''
as $$
declare
  v_vehicle_id uuid;
begin
  -- NEW exists only on insert (vehicles), OLD only on delete (vehicle_fuel_types).
  if tg_op = 'INSERT' then
    v_vehicle_id := new.id;
  else
    v_vehicle_id := old.vehicle_id;
  end if;

  if exists (select 1 from public.vehicles v where v.id = v_vehicle_id)
    and not exists (select 1 from public.vehicle_fuel_types vf where vf.vehicle_id = v_vehicle_id) then
    raise exception 'A car needs at least one fuel'
      using errcode = '22023', hint = 'vehicle_without_fuel';
  end if;
  return null;
end;
$$;

comment on function public.check_vehicle_has_fuel() is
  'Constraint trigger: at commit, a car that still exists must have at least one fuel (22023).';

revoke execute on function public.check_vehicle_has_fuel() from public;

drop trigger if exists vehicles_need_fuel on public.vehicles;
create constraint trigger vehicles_need_fuel
  after insert on public.vehicles
  deferrable initially deferred
  for each row execute function public.check_vehicle_has_fuel();

drop trigger if exists vehicle_fuel_types_keep_one on public.vehicle_fuel_types;
create constraint trigger vehicle_fuel_types_keep_one
  after delete on public.vehicle_fuel_types
  deferrable initially deferred
  for each row execute function public.check_vehicle_has_fuel();
