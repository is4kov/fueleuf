-- Storage for expense photos (#58): one private bucket. A file can be uploaded, opened or deleted
-- only when a row of `expense_photos` with the same path is visible to the user, so the table's
-- access rules (active members of the expense's family) and its 20-photo limit cover the files too.
-- The app adds the row first, then uploads the file; it deletes the file first, then the row.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-photos', 'expense-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists expense_photo_files_select_member on storage.objects;
create policy expense_photo_files_select_member on storage.objects
  for select to authenticated
  using (
    bucket_id = 'expense-photos'
    and exists (select 1 from public.expense_photos p where p.storage_path = objects.name)
  );

drop policy if exists expense_photo_files_insert_member on storage.objects;
create policy expense_photo_files_insert_member on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'expense-photos'
    and exists (select 1 from public.expense_photos p where p.storage_path = objects.name)
  );

drop policy if exists expense_photo_files_delete_member on storage.objects;
create policy expense_photo_files_delete_member on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'expense-photos'
    and exists (select 1 from public.expense_photos p where p.storage_path = objects.name)
  );
