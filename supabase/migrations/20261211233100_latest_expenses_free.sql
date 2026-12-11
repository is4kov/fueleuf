-- latest_expenses_by_category() also returns whether the entry was free (#47), so the car page
-- shows "Free" instead of 0. Its result columns change, so it is dropped and created again (in
-- one transaction, so callers never miss it).

drop function if exists public.latest_expenses_by_category(uuid);

create function public.latest_expenses_by_category(p_vehicle_id uuid)
returns table (
  id uuid,
  category_key text,
  expense_date date,
  odometer_km integer,
  odometer_is_approx boolean,
  amount_kop bigint,
  bonus_kop bigint,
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
    e.id, e.category_key, e.expense_date, e.odometer_km, e.odometer_is_approx, e.amount_kop,
    e.bonus_kop, e.is_free, e.currency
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
