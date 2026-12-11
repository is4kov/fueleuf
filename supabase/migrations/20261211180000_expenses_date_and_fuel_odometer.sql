-- The form's blocking rules, also for any other API client (#10 review): a fuel expense needs the
-- odometer (consumption is counted from it), and no expense is dated in the future.

-- Added unvalidated first, then validated, so the lock on existing rows stays short.
alter table public.expenses
  drop constraint if exists expenses_fuel_needs_odometer;
alter table public.expenses
  add constraint expenses_fuel_needs_odometer
  check (category_key <> 'fuel' or odometer_km is not null) not valid;
alter table public.expenses
  validate constraint expenses_fuel_needs_odometer;

-- "Today" is the family's day in Ukraine, not UTC: an entry made just after midnight in Kyiv
-- carries the new date. Checked on insert and when the date changes, so old rows can still be edited.
create or replace function public.check_expense_date_not_future()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.expense_date is not distinct from old.expense_date then
    return new;
  end if;

  if new.expense_date > (now() at time zone 'Europe/Kyiv')::date then
    raise exception 'An expense cannot be dated in the future'
      using errcode = '22023', hint = 'expense_date_in_future';
  end if;
  return new;
end;
$$;

comment on function public.check_expense_date_not_future() is
  'Trigger: refuses an expense dated after today in Kyiv (22023, hint expense_date_in_future).';

revoke execute on function public.check_expense_date_not_future() from public;

drop trigger if exists expenses_date_not_future on public.expenses;
create trigger expenses_date_not_future
  before insert or update of expense_date on public.expenses
  for each row execute function public.check_expense_date_not_future();
