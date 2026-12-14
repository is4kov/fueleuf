-- Which family members drive which car (#65). The admin ticks them on the car form; the expense
-- form (#57) offers only these people as the driver, and notifications (#55) go to them.
-- A link is a setting, not history: unticking deletes it for good, and past expenses keep their
-- driver whatever the links say.

create table if not exists public.vehicle_drivers (
  vehicle_id uuid not null,
  family_id uuid not null,
  member_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (vehicle_id, member_id),
  -- Car and member always belong to the same family.
  foreign key (family_id, vehicle_id) references public.vehicles (family_id, id) on delete cascade,
  foreign key (family_id, member_id) references public.family_members (family_id, id) on delete cascade
);

comment on table public.vehicle_drivers is
  'Members who drive a car. family_id is copied from the car for RLS. Deleted for good when unticked.';

create index if not exists vehicle_drivers_family_id_idx on public.vehicle_drivers (family_id);
create index if not exists vehicle_drivers_family_member_idx on public.vehicle_drivers (family_id, member_id);
create index if not exists vehicle_drivers_family_vehicle_idx on public.vehicle_drivers (family_id, vehicle_id);
create index if not exists vehicle_drivers_created_by_idx on public.vehicle_drivers (created_by);

alter table public.vehicle_drivers enable row level security;

drop policy if exists vehicle_drivers_select_member on public.vehicle_drivers;
create policy vehicle_drivers_select_member on public.vehicle_drivers
  for select to authenticated
  using (public.is_family_member(family_id));

-- Only an active member can be made a driver; a removed member gets no new links.
drop policy if exists vehicle_drivers_insert_admin on public.vehicle_drivers;
create policy vehicle_drivers_insert_admin on public.vehicle_drivers
  for insert to authenticated
  with check (
    public.is_family_admin(family_id)
    and exists (
      select 1
      from public.family_members m
      where m.id = member_id and m.family_id = vehicle_drivers.family_id and m.is_active
    )
  );

drop policy if exists vehicle_drivers_delete_admin on public.vehicle_drivers;
create policy vehicle_drivers_delete_admin on public.vehicle_drivers
  for delete to authenticated
  using (public.is_family_admin(family_id));

grant select, delete on public.vehicle_drivers to authenticated;
grant insert (vehicle_id, family_id, member_id) on public.vehicle_drivers to authenticated;
grant select, insert, update, delete on public.vehicle_drivers to service_role;

-- Existing data: every active member drives every active car. Archived cars are left alone.
insert into public.vehicle_drivers (vehicle_id, family_id, member_id, created_by)
select v.id, v.family_id, m.id, null
from public.vehicles v
join public.family_members m on m.family_id = v.family_id and m.is_active
where not v.is_archived
on conflict (vehicle_id, member_id) do nothing;
