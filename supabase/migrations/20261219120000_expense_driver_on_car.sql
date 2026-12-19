-- An expense's driver must drive its car (#57): the member picked as responsible for it is one of
-- the car's drivers (vehicle_drivers, #65). Checked when an expense is added, and when its driver
-- or its car changes; an old entry whose driver no longer drives the car (or left the family) can
-- still be edited and deleted as long as neither is changed. Scripts are checked too: it is a
-- data rule, not an access rule.
-- 22023 with hint driver_not_on_car, so the app can say why.

create or replace function public.check_expense_driver_on_car()
returns trigger
language plpgsql
-- Invoker: members can read their family's cars, members and car drivers.
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
    and new.driver_member_id is not distinct from old.driver_member_id
    and new.vehicle_id is not distinct from old.vehicle_id then
    return new;
  end if;

  -- A car or driver of another family, or a caller who cannot see the family (RLS), is left to
  -- the foreign keys and RLS, which refuse it with their own errors.
  if exists (
    select 1
    from public.vehicles v
    join public.family_members m on m.family_id = v.family_id
    where v.id = new.vehicle_id
      and v.family_id = new.family_id
      and m.id = new.driver_member_id
  )
  and not exists (
    select 1
    from public.vehicle_drivers d
    where d.vehicle_id = new.vehicle_id and d.member_id = new.driver_member_id
  ) then
    raise exception 'The chosen driver does not drive this car'
      using errcode = '22023', hint = 'driver_not_on_car';
  end if;
  return new;
end;
$$;

comment on function public.check_expense_driver_on_car() is
  'Trigger: refuses a new expense, or a changed driver or car, when the driver does not drive the '
  'car (vehicle_drivers) (22023, hint driver_not_on_car).';

revoke execute on function public.check_expense_driver_on_car() from public;

drop trigger if exists expenses_driver_on_car on public.expenses;
create trigger expenses_driver_on_car
  before insert or update of driver_member_id, vehicle_id on public.expenses
  for each row execute function public.check_expense_driver_on_car();
