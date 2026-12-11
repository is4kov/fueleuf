-- Approximate odometer and fuel amounts (#43). When the exact reading or the liters are not known
-- (e.g. old entries typed in from memory), a member saves a rough number and marks it as such.
-- The app shows rough values with "≈", and an odometer out of order with a rough reading on
-- either side asks to confirm instead of blocking.

alter table public.expenses
  add column if not exists odometer_is_approx boolean not null default false,
  add column if not exists quantity_is_approx boolean not null default false;

comment on column public.expenses.odometer_is_approx is
  'True when odometer_km is a rough number, not an exact reading.';
comment on column public.expenses.quantity_is_approx is
  'True when quantity is a rough number (fuel only).';

-- Only a value that is there can be rough: a rough odometer needs a reading, rough fuel a quantity
-- (so a fuel entry; other categories carry no quantity).
alter table public.expenses drop constraint if exists expenses_odometer_approx_needs_value;
alter table public.expenses
  add constraint expenses_odometer_approx_needs_value
  check (not odometer_is_approx or odometer_km is not null);

alter table public.expenses drop constraint if exists expenses_quantity_approx_needs_value;
alter table public.expenses
  add constraint expenses_quantity_approx_needs_value
  check (not quantity_is_approx or quantity is not null);

grant insert (odometer_is_approx, quantity_is_approx) on public.expenses to authenticated;
grant update (odometer_is_approx, quantity_is_approx) on public.expenses to authenticated;
