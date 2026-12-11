-- The latest expense of each category of one car (#10), for the car page: "Fuel: 5 Dec,
-- 120 500 km". One row per category that has an entry; deleted entries are skipped.

create index if not exists expenses_vehicle_id_category_key_expense_date_idx
  on public.expenses (vehicle_id, category_key, expense_date desc)
  where deleted_at is null;

create or replace function public.latest_expenses_by_category(p_vehicle_id uuid)
returns table (
  id uuid,
  category_key text,
  expense_date date,
  odometer_km integer,
  amount_kop bigint,
  currency char(3)
)
language sql
stable
-- Invoker: RLS shows only the caller's family's expenses.
security invoker
set search_path = ''
as $$
  select distinct on (e.category_key)
    e.id, e.category_key, e.expense_date, e.odometer_km, e.amount_kop, e.currency
  from public.expenses e
  where e.vehicle_id = p_vehicle_id
    and e.deleted_at is null
  order by e.category_key, e.expense_date desc, e.created_at desc;
$$;

comment on function public.latest_expenses_by_category(uuid) is
  'The latest non-deleted expense of each category of a car (RLS applies).';

revoke execute on function public.latest_expenses_by_category(uuid) from public;
grant execute on function public.latest_expenses_by_category(uuid) to authenticated, service_role;
