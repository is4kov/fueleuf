-- How early reminders show (#34), one setting per family: this many days before the date or km
-- before the mileage, whichever comes first. The app offers the values below in drop-down lists.

alter table public.families
  add column if not exists reminder_lead_days smallint not null default 7;
alter table public.families
  add column if not exists reminder_lead_km integer not null default 500;

comment on column public.families.reminder_lead_days is
  'Reminders show this many days before their date (30 is shown as one month).';
comment on column public.families.reminder_lead_km is
  'Reminders show this many km before their mileage.';

alter table public.families drop constraint if exists families_reminder_lead_days_allowed;
alter table public.families
  add constraint families_reminder_lead_days_allowed check (reminder_lead_days in (2, 7, 14, 30));

alter table public.families drop constraint if exists families_reminder_lead_km_allowed;
alter table public.families
  add constraint families_reminder_lead_km_allowed check (reminder_lead_km in (50, 100, 250, 500));

-- Policy families_update_admin applies: only the admin changes them.
grant update (reminder_lead_days, reminder_lead_km) on public.families to authenticated;
