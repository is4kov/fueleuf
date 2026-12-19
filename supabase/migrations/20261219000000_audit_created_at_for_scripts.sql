-- Scripts (service role, `postgres`) may set `created_at` on insert, as they already may set
-- `created_by`: integration tests need entries added in the past to check the 24-hour edit limit
-- (#39). API roles are never granted the audit columns, and for a signed-in user the database still
-- stamps the server time, so members cannot fake it.

create or replace function public.set_audit_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := case
      when auth.uid() is null then coalesce(new.created_at, now())
      else now()
    end;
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
  'Trigger: fills created_at/created_by on insert and updated_at/updated_by on every write; '
  'scripts (no signed-in user) keep the created_at/created_by they send.';

revoke execute on function public.set_audit_columns() from public;
