-- Who may delete an expense photo for good (#60): the family admin any photo at any time; a member
-- only a photo they added themselves, and only while they may still change its expense (#39: their
-- own entry, within 24 hours of adding it). The rule lives in one function, used for the photo row
-- and for its file.

create or replace function public.can_delete_expense_photo(
  p_family_id uuid,
  p_expense_id uuid,
  p_created_by uuid
)
returns boolean
language sql
stable
-- Invoker: a member sees every expense of their family, which is all this reads.
security invoker
set search_path = ''
as $$
  -- Always true or false, never null: a photo with no author (added by a script) is the admin's
  -- alone.
  select public.is_family_admin(p_family_id)
    or (
      p_created_by is not null
      and p_created_by is not distinct from (select auth.uid())
      and exists (
        select 1 from public.expenses e
        where e.id = p_expense_id
          and e.family_id = p_family_id
          and public.can_change_expense(e.family_id, e.created_by, e.created_at)
      )
    );
$$;

comment on function public.can_delete_expense_photo(uuid, uuid, uuid) is
  'True when the current user may delete a photo of the expense added by p_created_by: the family '
  'admin always, a member their own photo while they may change the expense.';

revoke execute on function public.can_delete_expense_photo(uuid, uuid, uuid) from public;
grant execute on function public.can_delete_expense_photo(uuid, uuid, uuid)
  to authenticated, service_role;

-- The row: a trigger next to the family policy (expense_photos_delete_member), as for expenses, so
-- the app gets a clear reason (42501, hint expense_change_closed) instead of a delete that quietly
-- removes nothing. Scripts (no signed-in user) are not checked.
-- A member may always clear their own listing that has no file: the app deletes the file first, so
-- the 24 hours may run out before the row goes, and a failed upload never had a file. Only the
-- trigger looks at the files: the file policy below calls the function, so it cannot do it there.
create or replace function public.check_expense_photo_delete_allowed()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and not public.can_delete_expense_photo(old.family_id, old.expense_id, old.created_by)
    and not (
      old.created_by is not distinct from (select auth.uid())
      -- The file is visible to whoever sees the row, so a file that exists is always found.
      and not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'expense-photos' and o.name = old.storage_path
      )
    ) then
    raise exception 'This photo cannot be deleted by this user'
      using errcode = '42501', hint = 'expense_change_closed';
  end if;
  return old;
end;
$$;

comment on function public.check_expense_photo_delete_allowed() is
  'Trigger: refuses deleting a photo unless can_delete_expense_photo() allows it or it is the '
  'user''s own and has no file (42501, hint expense_change_closed); scripts are not checked.';

revoke execute on function public.check_expense_photo_delete_allowed() from public;

drop trigger if exists expense_photos_delete_allowed on public.expense_photos;
create trigger expense_photos_delete_allowed
  before delete on public.expense_photos
  for each row execute function public.check_expense_photo_delete_allowed();

-- The file: the same rule, in the access policy of the bucket.
drop policy if exists expense_photo_files_delete_member on storage.objects;
create policy expense_photo_files_delete_member on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'expense-photos'
    and exists (
      select 1 from public.expense_photos p
      where p.storage_path = objects.name
        and public.can_delete_expense_photo(p.family_id, p.expense_id, p.created_by)
    )
  );
