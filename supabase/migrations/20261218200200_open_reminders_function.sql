-- Reminders that still count (#34), due or not: the app works out which ones to show, because
-- "today" is the phone's day and the family sets how early they show.

create or replace function public.open_reminders()
returns table (
  expense_id uuid,
  vehicle_id uuid,
  vehicle_name text,
  category_key text,
  category_sort_order smallint,
  expense_date date,
  odometer_km integer,
  remind_after_months smallint,
  remind_after_km integer,
  current_odometer_km integer
)
language sql
stable
-- Invoker: RLS shows only the caller's family's cars and expenses.
security invoker
set search_path = ''
as $$
  with latest as (
    select distinct on (e.vehicle_id, e.category_key)
      e.id, e.vehicle_id, e.category_key, e.expense_date, e.odometer_km,
      e.remind_after_months, e.remind_after_km, e.reminder_dismissed_at
    from public.expenses e
    where e.deleted_at is null
    order by e.vehicle_id, e.category_key, e.expense_date desc, e.created_at desc
  )
  select
    l.id, l.vehicle_id, v.name, l.category_key, c.sort_order, l.expense_date, l.odometer_km,
    l.remind_after_months, l.remind_after_km,
    (
      select max(o.odometer_km)
      from public.expenses o
      where o.vehicle_id = l.vehicle_id and o.deleted_at is null
    )
  from latest l
  join public.vehicles v on v.id = l.vehicle_id
  join public.expense_categories c on c.key = l.category_key
  where not v.is_archived
    and l.reminder_dismissed_at is null
    and (l.remind_after_months is not null or l.remind_after_km is not null);
$$;

comment on function public.open_reminders() is
  'Reminders of active cars that are not dismissed and whose expense is still the newest of its car '
  'and category, with the highest odometer reading of the car (RLS applies).';

revoke execute on function public.open_reminders() from public;
grant execute on function public.open_reminders() to authenticated, service_role;
