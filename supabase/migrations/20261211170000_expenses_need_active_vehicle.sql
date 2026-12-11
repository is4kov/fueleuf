-- An archived car takes no new expenses (#10): a sold car's history stays as it is. Adding an
-- expense to an archived car, or moving one onto it, is refused; editing, deleting or restoring an
-- expense that is already there stays allowed, so old mistakes can still be fixed.

create or replace function public.check_expense_vehicle_active()
returns trigger
language plpgsql
-- Invoker: members can read their family's cars; a car of another family fails the foreign key.
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.vehicle_id is not distinct from old.vehicle_id then
    return new;
  end if;

  if exists (select 1 from public.vehicles v where v.id = new.vehicle_id and v.is_archived) then
    raise exception 'The car is archived and takes no new expenses'
      using errcode = '22023', hint = 'vehicle_archived';
  end if;
  return new;
end;
$$;

comment on function public.check_expense_vehicle_active() is
  'Trigger: refuses a new expense, or an expense moved, onto an archived car (22023, hint vehicle_archived).';

revoke execute on function public.check_expense_vehicle_active() from public;

drop trigger if exists expenses_need_active_vehicle on public.expenses;
create trigger expenses_need_active_vehicle
  before insert or update of vehicle_id on public.expenses
  for each row execute function public.check_expense_vehicle_active();
