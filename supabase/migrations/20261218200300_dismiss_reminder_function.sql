-- Dismissing a reminder (#34) for the whole family. Any active member of the expense's family may
-- dismiss, whoever may edit the expense itself (#39): SECURITY DEFINER, so the function checks the
-- family itself and changes only reminder_dismissed_at. The trigger set_reminder_dismissed_at stamps
-- the server time and keeps the expense's updated_at/updated_by.

create or replace function public.dismiss_reminder(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.expenses e
  set reminder_dismissed_at = now()
  where e.id = p_expense_id
    and e.deleted_at is null
    and (e.remind_after_months is not null or e.remind_after_km is not null)
    and public.is_family_member(e.family_id);

  if not found then
    raise exception 'reminder not found' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.dismiss_reminder(uuid) is
  'Dismisses the reminder of a non-deleted expense for the whole family; any active member of its '
  'family. Raises P0002 when there is no such reminder for the caller.';

revoke execute on function public.dismiss_reminder(uuid) from public;
grant execute on function public.dismiss_reminder(uuid) to authenticated, service_role;
