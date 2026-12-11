-- The unit each fuel is bought in (#9), so the app shows "l", "m³" or "kWh" from data, and a new
-- fuel (e.g. hydrogen) needs only a row here plus its labels in the locale files.

alter table public.fuel_types
  add column if not exists unit text not null default 'l';

alter table public.fuel_types
  drop constraint if exists fuel_types_unit_check;
alter table public.fuel_types
  add constraint fuel_types_unit_check check (unit in ('l', 'm3', 'kwh'));

comment on column public.fuel_types.unit is
  'Unit of expenses.quantity for this fuel: l (liters), m3 (cubic meters) or kwh. Labels live in the locale files.';

update public.fuel_types set unit = 'l' where key in ('petrol', 'diesel', 'lpg');
update public.fuel_types set unit = 'm3' where key = 'cng';
update public.fuel_types set unit = 'kwh' where key = 'electric';
