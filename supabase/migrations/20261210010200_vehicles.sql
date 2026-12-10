-- Cars of a family and the fuels each one takes (a bi-fuel car has two: petrol + lpg).
-- Cars are archived, never deleted, so their history stays. Only the admin manages them (#9).

-- Fuel keys, shown through the locale files (e.g. `fuelTypes.lpg`). Read-only for the app;
-- new fuels are added by a migration.
create table if not exists public.fuel_types (
  key text primary key constraint fuel_types_key_format check (key ~ '^[a-z][a-z0-9_]*$'),
  sort_order smallint not null default 0
);

comment on table public.fuel_types is 'Fuel keys (petrol, lpg, electric...). Labels live in the locale files.';

insert into public.fuel_types (key, sort_order)
values ('petrol', 10), ('diesel', 20), ('lpg', 30), ('cng', 40), ('electric', 50)
on conflict (key) do update set sort_order = excluded.sort_order;

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null constraint vehicles_name_length check (char_length(btrim(name)) between 1 and 50),
  make text constraint vehicles_make_length check (char_length(make) <= 50),
  model text constraint vehicles_model_length check (char_length(model) <= 50),
  year smallint constraint vehicles_year_range check (year between 1900 and 2100),
  plate text constraint vehicles_plate_length check (char_length(plate) <= 20),
  initial_odometer_km integer not null default 0
    constraint vehicles_initial_odometer_km_non_negative check (initial_odometer_km >= 0),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  -- Target of composite foreign keys that keep fuel types and expenses inside the car's family.
  constraint vehicles_family_id_id_key unique (family_id, id)
);

comment on table public.vehicles is 'A family car. Archived when sold, never deleted.';
comment on column public.vehicles.initial_odometer_km is 'Odometer when the car was added, in km.';

drop trigger if exists set_audit_columns on public.vehicles;
create trigger set_audit_columns
  before insert or update on public.vehicles
  for each row execute function public.set_audit_columns();

create table if not exists public.vehicle_fuel_types (
  vehicle_id uuid not null,
  family_id uuid not null,
  fuel_type text not null references public.fuel_types (key),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (vehicle_id, fuel_type),
  foreign key (family_id, vehicle_id) references public.vehicles (family_id, id) on delete cascade
);

comment on table public.vehicle_fuel_types is 'Fuels a car takes. family_id is copied from the car for RLS.';

create index if not exists vehicle_fuel_types_family_id_idx on public.vehicle_fuel_types (family_id);
create index if not exists vehicle_fuel_types_fuel_type_idx on public.vehicle_fuel_types (fuel_type);

-- Audit foreign keys to auth.users: indexed so deleting a user does not scan the tables.
create index if not exists vehicles_created_by_idx on public.vehicles (created_by);
create index if not exists vehicles_updated_by_idx on public.vehicles (updated_by);
create index if not exists vehicle_fuel_types_created_by_idx on public.vehicle_fuel_types (created_by);

-- RLS: members see the cars of their family; only the admin adds or edits them.

alter table public.fuel_types enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_fuel_types enable row level security;

drop policy if exists fuel_types_select_all on public.fuel_types;
create policy fuel_types_select_all on public.fuel_types
  for select to authenticated
  using (true);

drop policy if exists vehicles_select_member on public.vehicles;
create policy vehicles_select_member on public.vehicles
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists vehicles_insert_admin on public.vehicles;
create policy vehicles_insert_admin on public.vehicles
  for insert to authenticated
  with check (public.is_family_admin(family_id));

drop policy if exists vehicles_update_admin on public.vehicles;
create policy vehicles_update_admin on public.vehicles
  for update to authenticated
  using (public.is_family_admin(family_id))
  with check (public.is_family_admin(family_id));

drop policy if exists vehicle_fuel_types_select_member on public.vehicle_fuel_types;
create policy vehicle_fuel_types_select_member on public.vehicle_fuel_types
  for select to authenticated
  using (public.is_family_member(family_id));

drop policy if exists vehicle_fuel_types_insert_admin on public.vehicle_fuel_types;
create policy vehicle_fuel_types_insert_admin on public.vehicle_fuel_types
  for insert to authenticated
  with check (public.is_family_admin(family_id));

-- Removing a fuel from a car is allowed; expenses that use it block the delete (foreign key).
drop policy if exists vehicle_fuel_types_delete_admin on public.vehicle_fuel_types;
create policy vehicle_fuel_types_delete_admin on public.vehicle_fuel_types
  for delete to authenticated
  using (public.is_family_admin(family_id));

-- Grants. Audit columns are filled by the trigger or column defaults, never sent by the app;
-- a car never moves to another family.

grant select on public.fuel_types to authenticated;
grant select on public.vehicles to authenticated;
grant insert (id, family_id, name, make, model, year, plate, initial_odometer_km) on public.vehicles to authenticated;
grant update (name, make, model, year, plate, initial_odometer_km, is_archived) on public.vehicles to authenticated;
grant select, delete on public.vehicle_fuel_types to authenticated;
grant insert (vehicle_id, family_id, fuel_type) on public.vehicle_fuel_types to authenticated;

grant select, insert, update, delete on public.fuel_types to service_role;
grant select, insert, update, delete on public.vehicles to service_role;
grant select, insert, update, delete on public.vehicle_fuel_types to service_role;
