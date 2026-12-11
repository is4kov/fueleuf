-- latest_expenses_by_category() also returns the bonuses spent (#36), so the car page can show a
-- fill-up paid with bonuses as "0,00 ₴ + 1 000,00 ₴ in bonuses" instead of a bare 0. Its result
-- columns change, so it is dropped and created again (in one transaction, so callers never miss it).

drop function if exists public.latest_expenses_by_category(uuid);

create function public.latest_expenses_by_category(p_vehicle_id uuid)
returns table (
  id uuid,
  category_key text,
  expense_date date,
  odometer_km integer,
  amount_kop bigint,
  bonus_kop bigint,
  currency char(3)
)
language sql
stable
-- Invoker: RLS shows only the caller's family's expenses.
security invoker
set search_path = ''
as $$
  select distinct on (e.category_key)
    e.id, e.category_key, e.expense_date, e.odometer_km, e.amount_kop, e.bonus_kop, e.currency
  from public.expenses e
  where e.vehicle_id = p_vehicle_id
    and e.deleted_at is null
  order by e.category_key, e.expense_date desc, e.created_at desc;
$$;

comment on function public.latest_expenses_by_category(uuid) is
  'The latest non-deleted expense of each category of a car, with bonuses spent (RLS applies).';

revoke execute on function public.latest_expenses_by_category(uuid) from public;
grant execute on function public.latest_expenses_by_category(uuid) to authenticated, service_role;
