-- Shared trigger that fills the audit columns `created_at`, `created_by`, `updated_at` and
-- `updated_by`, so the app never sends them and nobody can fake them.
-- On insert it sets all four; on update it keeps the created_* values and sets the updated_* ones.
-- `auth.uid()` is null for the service role and `postgres` (seeding, admin scripts): then the value
-- the statement sent is kept. API roles are never granted these columns, so they cannot send one.
-- Trigger functions are not called through the API, so nobody needs EXECUTE on it.

create or replace function public.set_audit_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

comment on function public.set_audit_columns() is
  'Trigger: fills created_at/created_by on insert and updated_at/updated_by on every write.';

revoke execute on function public.set_audit_columns() from public;
