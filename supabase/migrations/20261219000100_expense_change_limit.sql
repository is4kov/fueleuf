-- Who may change an expense (#39): the member who added it, within 24 hours of adding it, and the
-- family admin at any time. "Change" covers editing, deleting (soft delete) and restoring.
-- The rule lives in one function, used by the trigger below and by the photo insert policy.
-- A trigger rather than an RLS policy refuses the change, so the app gets a clear reason (42501,
-- hint expense_change_closed) instead of an update that quietly changes nothing.

create or replace function public.can_change_expense(
  p_family_id uuid,
  p_created_by uuid,
  p_created_at timestamptz
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  -- Always true or false, never null: an entry with no author (added by a script, or its account
  -- was deleted) is the admin's alone, also in its first 24 hours.
  select public.is_family_admin(p_family_id)
    or (
      p_created_by is not null
      and p_created_by is not distinct from (select auth.uid())
      and p_created_at > now() - interval '24 hours'
      and public.is_family_member(p_family_id)
    );
$$;

comment on function public.can_change_expense(uuid, uuid, timestamptz) is
  'True when the current user may change an expense of the family added by p_created_by at '
  'p_created_at: the family admin always, its author within 24 hours.';

revoke execute on function public.can_change_expense(uuid, uuid, timestamptz) from public;
grant execute on function public.can_change_expense(uuid, uuid, timestamptz)
  to authenticated, service_role;

-- Dismissing a reminder (dismiss_reminder(), only reminder_dismissed_at changes) is open to every
-- member and is not checked. Scripts (no signed-in user) are not checked either. The trigger is
-- named to run before the other update triggers (alphabetical), so it sees the row as sent.
create or replace function public.check_expense_change_allowed()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  rest_new public.expenses := new;
  rest_old public.expenses := old;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  -- Only a real dismissal is let through: an update that changes nothing is still checked, as it
  -- would stamp updated_by. The audit columns are left out of the comparison, so it does not
  -- depend on whether set_audit_columns has run yet.
  rest_new.reminder_dismissed_at := null;
  rest_new.updated_at := null;
  rest_new.updated_by := null;
  rest_old.reminder_dismissed_at := null;
  rest_old.updated_at := null;
  rest_old.updated_by := null;
  if new.reminder_dismissed_at is distinct from old.reminder_dismissed_at
    and rest_new is not distinct from rest_old then
    return new;
  end if;

  if not coalesce(
    public.can_change_expense(old.family_id, old.created_by, old.created_at), false
  ) then
    raise exception 'This expense can no longer be changed by this user'
      using errcode = '42501', hint = 'expense_change_closed';
  end if;
  return new;
end;
$$;

comment on function public.check_expense_change_allowed() is
  'Trigger: refuses a change of an expense unless can_change_expense() allows it (42501, hint '
  'expense_change_closed); dismissing its reminder and scripts are not checked.';

revoke execute on function public.check_expense_change_allowed() from public;

drop trigger if exists expenses_change_allowed on public.expenses;
create trigger expenses_change_allowed
  before update on public.expenses
  for each row execute function public.check_expense_change_allowed();
