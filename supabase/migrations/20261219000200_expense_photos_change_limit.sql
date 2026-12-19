-- Adding a photo to an expense follows the edit limit of #39: its author within 24 hours of adding
-- the expense, the family admin always. Removing a photo stays open to every member until #60.

drop policy if exists expense_photos_insert_member on public.expense_photos;
create policy expense_photos_insert_member on public.expense_photos
  for insert to authenticated
  with check (
    public.is_family_member(family_id)
    and exists (
      select 1 from public.expenses e
      where e.id = expense_photos.expense_id
        and e.deleted_at is null
        and public.can_change_expense(e.family_id, e.created_by, e.created_at)
    )
  );
