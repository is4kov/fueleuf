-- Photos attached to an expense (#58): receipts, purchase papers, any paper document. The files
-- live in Storage (bucket `expense-photos`, next migration); this table lists them, so access
-- rules, the per-expense limit and the order are plain SQL. The phone shrinks each photo to a JPEG
-- before upload. Removing a photo deletes it for good (no soft delete: kept files would use space);
-- a soft-deleted expense keeps its photos, so a restore brings them back. Hard-deleting an expense
-- or a family (scripts only) cascades to these rows but not to the files: such a script removes
-- the files first (they become unreachable through the API once the rows are gone).
-- Storage-neutral: the table keeps only a relative file path, so the files can move to another
-- storage without a schema change.

-- Target of the composite foreign key that keeps a photo inside its expense's family.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'expenses_family_id_id_key') then
    alter table public.expenses add constraint expenses_family_id_id_key unique (family_id, id);
  end if;
end;
$$;

create table if not exists public.expense_photos (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  expense_id uuid not null,
  -- `<family_id>/<expense_id>/<id>.jpg`: the first folder is the family, so files of one family
  -- stay together. Generated, so the app cannot point a row at another family's file.
  storage_path text generated always as (
    family_id::text || '/' || expense_id::text || '/' || id::text || '.jpg'
  ) stored,
  size_bytes integer not null
    constraint expense_photos_size_bytes_range check (size_bytes between 1 and 1048576),
  width integer not null constraint expense_photos_width_range check (width between 1 and 4096),
  height integer not null constraint expense_photos_height_range check (height between 1 and 4096),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint expense_photos_storage_path_key unique (storage_path),
  constraint expense_photos_expense_fkey foreign key (family_id, expense_id)
    references public.expenses (family_id, id) on delete cascade
);

comment on table public.expense_photos is
  'Photos of an expense; the file is in Storage at storage_path. Deleted for good, never soft-deleted.';
comment on column public.expense_photos.storage_path is
  'File path relative to the photo storage: <family_id>/<expense_id>/<id>.jpg.';
comment on column public.expense_photos.size_bytes is 'File size after shrinking on the phone.';

create index if not exists expense_photos_expense_id_created_at_idx
  on public.expense_photos (expense_id, created_at);
create index if not exists expense_photos_family_id_expense_id_idx
  on public.expense_photos (family_id, expense_id);
-- Audit foreign keys to auth.users: indexed so deleting a user does not scan the table.
create index if not exists expense_photos_created_by_idx on public.expense_photos (created_by);
create index if not exists expense_photos_updated_by_idx on public.expense_photos (updated_by);

drop trigger if exists set_audit_columns on public.expense_photos;
create trigger set_audit_columns
  before insert or update on public.expense_photos
  for each row execute function public.set_audit_columns();

-- At most 20 photos per expense (EXPENSE_PHOTOS_MAX in src/constants/limits.js).
create or replace function public.check_expense_photo_limit()
returns trigger
language plpgsql
-- Invoker: a member sees every photo of their family's expenses, which is all this counts.
security invoker
set search_path = ''
as $$
begin
  -- One adder per expense at a time, so two phones cannot both add the 20th photo.
  perform pg_advisory_xact_lock(hashtextextended('expense_photos:' || new.expense_id::text, 0));
  if (select count(*) from public.expense_photos p where p.expense_id = new.expense_id) > 20 then
    raise exception 'An expense has at most 20 photos'
      using errcode = '22023', hint = 'expense_photo_limit';
  end if;
  return null;
end;
$$;

comment on function public.check_expense_photo_limit() is
  'Trigger: refuses a photo beyond the 20th of an expense (22023, hint expense_photo_limit).';

revoke execute on function public.check_expense_photo_limit() from public;

-- After the row is in, so rows added earlier in the same statement or transaction count too.
drop trigger if exists expense_photos_limit on public.expense_photos;
create trigger expense_photos_limit
  after insert on public.expense_photos
  for each row execute function public.check_expense_photo_limit();

-- RLS: every active member sees, adds and removes the photos of their family's expenses (the
-- owner's choice for #58; the edit limits of #39 will cover photos too). New photos go only to an
-- expense that is not deleted.

alter table public.expense_photos enable row level security;

drop policy if exists expense_photos_select_member on public.expense_photos;
create policy expense_photos_select_member on public.expense_photos
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists expense_photos_insert_member on public.expense_photos;
create policy expense_photos_insert_member on public.expense_photos
  for insert to authenticated
  with check (
    public.is_family_member(family_id)
    and exists (
      select 1 from public.expenses e
      where e.id = expense_photos.expense_id and e.deleted_at is null
    )
  );

drop policy if exists expense_photos_delete_member on public.expense_photos;
create policy expense_photos_delete_member on public.expense_photos
  for delete to authenticated
  using (public.is_family_member(family_id));

-- Grants. No UPDATE: a photo is added or removed, never changed. Audit columns and the path are
-- filled by the database.
grant select, delete on public.expense_photos to authenticated;
grant insert (id, family_id, expense_id, size_bytes, width, height)
  on public.expense_photos to authenticated;
grant select, insert, update, delete on public.expense_photos to service_role;
