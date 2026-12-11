-- Spending totals for the Expenses tab (#11): the sum and number of entries per car, year and
-- category, for one car or all cars and an optional date range. The app adds the rows up car by
-- car (no total across cars), per year and, on request, per category. Deleted entries are skipped.

create or replace function public.expense_totals(
  p_vehicle_id uuid default null,
  p_from date default null,
  p_to date default null
)
returns table (
  vehicle_id uuid,
  year integer,
  category_key text,
  currency char(3),
  amount_kop bigint,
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
    sum(e.amount_kop)::bigint as amount_kop,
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
  'Sum and count of non-deleted expenses per car, year, category and currency; optional car and '
  'date range (both ends included). RLS applies.';

revoke execute on function public.expense_totals(uuid, date, date) from public;
grant execute on function public.expense_totals(uuid, date, date) to authenticated, service_role;
