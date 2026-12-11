-- Money names say nothing about one currency (#45): `*_kop` columns become `*_minor` (integer
-- minor units of the row's `currency`). Renames keep data, column grants and checks; the checks
-- named after the old columns are renamed too. The two SQL functions read the columns by name and
-- return them, so they are dropped and created again with `*_minor` results (one transaction, so
-- callers never miss them).

alter table public.expenses rename column amount_kop to amount_minor;
alter table public.expenses rename column bonus_kop to bonus_minor;
alter table public.expenses rename column price_per_unit_kop to price_per_unit_minor;

alter table public.expenses
  rename constraint expenses_amount_kop_non_negative to expenses_amount_minor_non_negative;
alter table public.expenses
  rename constraint expenses_bonus_kop_positive to expenses_bonus_minor_positive;
alter table public.expenses
  rename constraint expenses_price_per_unit_kop_positive to expenses_price_per_unit_minor_positive;

comment on column public.expenses.amount_minor is
  'Money paid, in minor units of `currency`; 0 only for a free entry (is_free) or a fill-up paid '
  'fully with bonuses.';
comment on column public.expenses.bonus_minor is
  'Bonuses spent on this fill-up, in minor units of `currency`; null when none. Fuel entries '
  'only. Not part of amount_minor: money paid + bonuses = value of the fuel.';
comment on column public.expenses.price_per_unit_minor is
  'Pump price per unit of quantity, in minor units of `currency`; may not match '
  'amount/quantity exactly.';
comment on column public.expenses.is_free is
  'True when the expense cost nothing (e.g. a free warranty service): amount_minor is 0, no '
  'bonuses.';

drop function if exists public.expense_totals(uuid, date, date);

create function public.expense_totals(
  p_vehicle_id uuid default null,
  p_from date default null,
  p_to date default null
)
returns table (
  vehicle_id uuid,
  year integer,
  category_key text,
  currency char(3),
  amount_minor bigint,
  bonus_minor bigint,
  entry_count integer
)
language sql
stable
-- Invoker: RLS shows only the caller's family's expenses.
security invoker
set search_path = ''
as $$
  select
    e.vehicle_id,
    extract(year from e.expense_date)::integer as year,
    e.category_key,
    e.currency,
    sum(e.amount_minor)::bigint as amount_minor,
    coalesce(sum(e.bonus_minor), 0)::bigint as bonus_minor,
    count(*)::integer as entry_count
  from public.expenses e
  where e.deleted_at is null
    and (p_vehicle_id is null or e.vehicle_id = p_vehicle_id)
    and (p_from is null or e.expense_date >= p_from)
    and (p_to is null or e.expense_date <= p_to)
  group by e.vehicle_id, extract(year from e.expense_date), e.category_key, e.currency
  order by e.vehicle_id, year desc, e.category_key;
$$;

comment on function public.expense_totals(uuid, date, date) is
  'Sum of money paid and of bonuses spent, and count, of non-deleted expenses per car, year, '
  'category and currency; optional car and date range (both ends included). RLS applies.';

revoke execute on function public.expense_totals(uuid, date, date) from public;
grant execute on function public.expense_totals(uuid, date, date) to authenticated, service_role;

drop function if exists public.latest_expenses_by_category(uuid);

create function public.latest_expenses_by_category(p_vehicle_id uuid)
returns table (
  id uuid,
  category_key text,
  expense_date date,
  odometer_km integer,
  odometer_is_approx boolean,
  amount_minor bigint,
  bonus_minor bigint,
  is_free boolean,
  currency char(3)
)
language sql
stable
-- Invoker: RLS shows only the caller's family's expenses.
security invoker
set search_path = ''
as $$
  select distinct on (e.category_key)
    e.id, e.category_key, e.expense_date, e.odometer_km, e.odometer_is_approx, e.amount_minor,
    e.bonus_minor, e.is_free, e.currency
  from public.expenses e
  where e.vehicle_id = p_vehicle_id
    and e.deleted_at is null
  order by e.category_key, e.expense_date desc, e.created_at desc;
$$;

comment on function public.latest_expenses_by_category(uuid) is
  'The latest non-deleted expense of each category of a car, with bonuses spent, whether the '
  'odometer is rough and whether it was free (RLS applies).';

revoke execute on function public.latest_expenses_by_category(uuid) from public;
grant execute on function public.latest_expenses_by_category(uuid) to authenticated, service_role;
