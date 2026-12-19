-- Where an expense happened (#56): an optional point, set by the member from the phone's location or
-- picked on a map. Five decimals are about 1 m, finer than a phone's location; the column type rounds
-- longer input. Visible to the family only, through the existing expense policies.

alter table public.expenses add column if not exists latitude numeric(7, 5);
alter table public.expenses add column if not exists longitude numeric(8, 5);

comment on column public.expenses.latitude is
  'Latitude of where the expense happened, in degrees (WGS 84); null when not set.';
comment on column public.expenses.longitude is
  'Longitude of where the expense happened, in degrees (WGS 84); null when not set.';

-- A point needs both numbers.
alter table public.expenses drop constraint if exists expenses_location_both_or_none;
alter table public.expenses
  add constraint expenses_location_both_or_none check ((latitude is null) = (longitude is null));

alter table public.expenses drop constraint if exists expenses_latitude_range;
alter table public.expenses
  add constraint expenses_latitude_range check (latitude between -90 and 90);

alter table public.expenses drop constraint if exists expenses_longitude_range;
alter table public.expenses
  add constraint expenses_longitude_range check (longitude between -180 and 180);

-- The existing expense policies and the change limit (#39) apply.
grant insert (latitude, longitude) on public.expenses to authenticated;
grant update (latitude, longitude) on public.expenses to authenticated;
