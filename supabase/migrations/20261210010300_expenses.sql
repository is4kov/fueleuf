-- Expenses: every cost of a car (fuel, repairs, other), entered by any member for any car of the
-- family. `created_by` is who typed it in, `driver_member_id` who was responsible. No "paid by".
-- Deleting is a soft delete (`deleted_at`). The phone may generate `id` itself (offline entries).

-- Category keys, shown through the locale files (e.g. `expenseCategories.repair`). Read-only for
-- the app; new categories are added by a migration.
create table if not exists public.expense_categories (
  key text primary key constraint expense_categories_key_format check (key ~ '^[a-z][a-z0-9_]*$'),
  sort_order smallint not null default 0
);

comment on table public.expense_categories is 'Expense category keys. Labels live in the locale files.';

insert into public.expense_categories (key, sort_order)
values
  ('fuel', 10),
  ('maintenance', 20),
  ('repair', 30),
  ('parts', 40),
  ('wash', 50),
  ('parking', 60),
  ('insurance', 70),
  ('tax', 80),
  ('other', 90)
on conflict (key) do update set sort_order = excluded.sort_order;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  vehicle_id uuid not null,
  category_key text not null references public.expense_categories (key),
  expense_date date not null default current_date,
  amount_kop bigint not null constraint expenses_amount_kop_positive check (amount_kop > 0),
  -- UAH only for now. The code column keeps more currencies a one-line migration (widen this check).
  currency char(3) not null default 'UAH' constraint expenses_currency_supported check (currency = 'UAH'),
  odometer_km integer constraint expenses_odometer_km_non_negative check (odometer_km >= 0),
  fuel_type text,
  quantity numeric(7, 2) constraint expenses_quantity_positive check (quantity > 0),
  price_per_unit_kop bigint constraint expenses_price_per_unit_kop_positive check (price_per_unit_kop > 0),
  is_full_tank boolean,
  description text constraint expenses_description_length check (char_length(description) <= 500),
  driver_member_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references auth.users (id) on delete set null,
  -- Car and driver belong to the expense's family; the fuel is one the car takes.
  constraint expenses_vehicle_fkey foreign key (family_id, vehicle_id) references public.vehicles (family_id, id),
  constraint expenses_driver_fkey foreign key (family_id, driver_member_id)
    references public.family_members (family_id, id),
  constraint expenses_fuel_type_fkey foreign key (vehicle_id, fuel_type)
    references public.vehicle_fuel_types (vehicle_id, fuel_type),
  -- Fuel entries name the fuel; other categories carry no fuel fields.
  constraint expenses_fuel_fields check (
    case
      when category_key = 'fuel' then fuel_type is not null
      else fuel_type is null and quantity is null and price_per_unit_kop is null and is_full_tank is null
    end
  )
);

comment on table public.expenses is 'Car expenses. Soft-deleted with deleted_at; the total amount is the truth.';
comment on column public.expenses.amount_kop is 'Total paid, in minor units of currency (kopiyky for UAH).';
comment on column public.expenses.quantity is 'Fuel bought, in the unit of fuel_type: liters (petrol, diesel, lpg), m3 (cng) or kWh (electric).';
comment on column public.expenses.price_per_unit_kop is 'Price per unit of quantity in minor units; may not match amount/quantity exactly.';
comment on column public.expenses.driver_member_id is 'Member responsible for the expense (the driver).';

create index if not exists expenses_family_id_expense_date_idx on public.expenses (family_id, expense_date desc);
create index if not exists expenses_vehicle_id_expense_date_idx on public.expenses (vehicle_id, expense_date desc);
create index if not exists expenses_vehicle_id_fuel_type_idx on public.expenses (vehicle_id, fuel_type);
create index if not exists expenses_family_id_driver_member_id_idx on public.expenses (family_id, driver_member_id);
create index if not exists expenses_category_key_idx on public.expenses (category_key);
-- Audit foreign keys to auth.users: indexed so deleting a user does not scan the table.
create index if not exists expenses_created_by_idx on public.expenses (created_by);
create index if not exists expenses_updated_by_idx on public.expenses (updated_by);
create index if not exists expenses_deleted_by_idx on public.expenses (deleted_by);

drop trigger if exists set_audit_columns on public.expenses;
create trigger set_audit_columns
  before insert or update on public.expenses
  for each row execute function public.set_audit_columns();

-- Soft delete bookkeeping: when deleted_at is set, the server stamps the time (the client clock is
-- not trusted) and deleted_by; a second change keeps the first values; clearing deleted_at restores
-- the expense and clears deleted_by. The service role and postgres keep the values they send.
create or replace function public.set_deleted_by()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.deleted_at is null then
    new.deleted_by := null;
  elsif tg_op = 'INSERT' or old.deleted_at is null then
    if auth.uid() is not null then
      new.deleted_at := now();
    end if;
    new.deleted_by := coalesce(auth.uid(), new.deleted_by);
  else
    new.deleted_at := old.deleted_at;
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end;
$$;

comment on function public.set_deleted_by() is 'Trigger: stamps deleted_at/deleted_by on soft delete, clears deleted_by on restore.';

revoke execute on function public.set_deleted_by() from public;

drop trigger if exists set_deleted_by on public.expenses;
create trigger set_deleted_by
  before insert or update on public.expenses
  for each row execute function public.set_deleted_by();

-- RLS: every active member reads, adds and edits the expenses of their own family.
-- Soft-deleted rows stay visible to members (the app filters them), so a soft delete can return the row.

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;

drop policy if exists expense_categories_select_all on public.expense_categories;
create policy expense_categories_select_all on public.expense_categories
  for select to authenticated
  using (true);

drop policy if exists expenses_select_member on public.expenses;
create policy expenses_select_member on public.expenses
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists expenses_insert_member on public.expenses;
create policy expenses_insert_member on public.expenses
  for insert to authenticated
  with check (public.is_family_member(family_id));

drop policy if exists expenses_update_member on public.expenses;
create policy expenses_update_member on public.expenses
  for update to authenticated
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));

-- Grants. No DELETE (soft delete only); audit columns are filled by triggers; an expense never
-- moves to another family.

grant select on public.expense_categories to authenticated;
grant select on public.expenses to authenticated;
grant insert (
  id, family_id, vehicle_id, category_key, expense_date, amount_kop, currency, odometer_km,
  fuel_type, quantity, price_per_unit_kop, is_full_tank, description, driver_member_id
) on public.expenses to authenticated;
grant update (
  vehicle_id, category_key, expense_date, amount_kop, currency, odometer_km,
  fuel_type, quantity, price_per_unit_kop, is_full_tank, description, driver_member_id, deleted_at
) on public.expenses to authenticated;

grant select, insert, update, delete on public.expense_categories to service_role;
grant select, insert, update, delete on public.expenses to service_role;
