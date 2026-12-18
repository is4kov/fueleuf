-- Service reminders (#34). A reminder is part of the expense it was set on: "remind me again after N
-- months and/or N km". It counts only while that expense is the newest of its car and category (see
-- open_reminders()), so the next entry clears it and deleting that entry brings it back.

alter table public.expenses add column if not exists remind_after_months smallint;
alter table public.expenses add column if not exists remind_after_km integer;
alter table public.expenses add column if not exists reminder_dismissed_at timestamptz;

comment on column public.expenses.remind_after_months is
  'Remind about the same work this many months after expense_date; null for no date reminder.';
comment on column public.expenses.remind_after_km is
  'Remind about the same work this many km after odometer_km; null for no distance reminder.';
comment on column public.expenses.reminder_dismissed_at is
  'When a member dismissed the reminder, for the whole family; null while it is on.';

alter table public.expenses drop constraint if exists expenses_remind_after_months_range;
alter table public.expenses
  add constraint expenses_remind_after_months_range check (remind_after_months between 1 and 120);

alter table public.expenses drop constraint if exists expenses_remind_after_km_range;
alter table public.expenses
  add constraint expenses_remind_after_km_range check (remind_after_km between 1 and 500000);

-- The distance is counted from the entry's own odometer.
alter table public.expenses drop constraint if exists expenses_remind_after_km_needs_odometer;
alter table public.expenses
  add constraint expenses_remind_after_km_needs_odometer
  check (remind_after_km is null or odometer_km is not null);

-- The next fill-up would clear a fuel reminder at once.
alter table public.expenses drop constraint if exists expenses_reminder_not_fuel;
alter table public.expenses
  add constraint expenses_reminder_not_fuel
  check (category_key <> 'fuel' or (remind_after_months is null and remind_after_km is null));

alter table public.expenses drop constraint if exists expenses_dismissed_needs_reminder;
alter table public.expenses
  add constraint expenses_dismissed_needs_reminder
  check (
    reminder_dismissed_at is null or remind_after_months is not null or remind_after_km is not null
  );

-- Dismissing stores the server's time, not the phone's. A changed reminder is a new one: it is on
-- again when its months, km, date or odometer change. Dismissing alone is not an edit of the expense:
-- the updated_* values stay. The trigger is named to run after `set_audit_columns` (alphabetical).
create or replace function public.set_reminder_dismissed_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rest_new public.expenses := new;
  rest_old public.expenses := old;
begin
  if new.remind_after_months is distinct from old.remind_after_months
    or new.remind_after_km is distinct from old.remind_after_km
    or new.expense_date is distinct from old.expense_date
    or new.odometer_km is distinct from old.odometer_km then
    new.reminder_dismissed_at := null;
  elsif new.reminder_dismissed_at is not null then
    new.reminder_dismissed_at := coalesce(old.reminder_dismissed_at, now());
  end if;

  rest_new.reminder_dismissed_at := null;
  rest_new.updated_at := null;
  rest_new.updated_by := null;
  rest_old.reminder_dismissed_at := null;
  rest_old.updated_at := null;
  rest_old.updated_by := null;
  if rest_new is not distinct from rest_old then
    new.updated_at := old.updated_at;
    new.updated_by := old.updated_by;
  end if;
  return new;
end;
$$;

comment on function public.set_reminder_dismissed_at() is
  'Trigger: stamps reminder_dismissed_at with the server time, clears it when the reminder changes, '
  'and keeps updated_at/updated_by when only the dismissal changed.';

revoke execute on function public.set_reminder_dismissed_at() from public;

drop trigger if exists expenses_set_reminder_dismissed_at on public.expenses;
drop trigger if exists set_reminder_dismissed_at on public.expenses;
create trigger set_reminder_dismissed_at
  before update on public.expenses
  for each row execute function public.set_reminder_dismissed_at();

-- The existing expense policies apply: any active member of the family. Dismissing goes through
-- dismiss_reminder() only, so it does not depend on who may edit the expense.
grant insert (remind_after_months, remind_after_km) on public.expenses to authenticated;
grant update (remind_after_months, remind_after_km) on public.expenses to authenticated;
