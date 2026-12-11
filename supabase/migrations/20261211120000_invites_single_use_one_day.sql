-- Invite links for #8: one link brings in one person, and it works for 1 day (the owner's choice;
-- the first version allowed 7). Links are created only by create_invite(), which makes the token on
-- the server, so the API loses its direct INSERT. used_at / used_by record who joined with the link.

alter table public.invites add column if not exists used_at timestamptz;
alter table public.invites
  add column if not exists used_by uuid references auth.users (id) on delete set null;

comment on column public.invites.used_at is 'When someone joined the family with this link; a used link no longer works.';
comment on column public.invites.used_by is 'The account that joined with this link.';

create index if not exists invites_used_by_idx on public.invites (used_by);

alter table public.invites alter column expires_at set default (now() + interval '1 day');

-- Links made under the 7-day rule are shortened to 1 day first, so the new check accepts them.
update public.invites
set expires_at = created_at + interval '1 day'
where expires_at > created_at + interval '1 day';

alter table public.invites drop constraint if exists invites_expires_within_7_days;
alter table public.invites drop constraint if exists invites_expires_within_1_day;
alter table public.invites
  add constraint invites_expires_within_1_day check (expires_at <= created_at + interval '1 day');

-- used_by never comes without used_at (it may turn null later, when that account is removed).
alter table public.invites drop constraint if exists invites_used_by_has_used_at;
alter table public.invites
  add constraint invites_used_by_has_used_at check (used_by is null or used_at is not null);

comment on table public.invites is 'Invite links of a family: hashed token, single use, 1-day expiry, revocable.';

-- Creating goes through create_invite() only.
drop policy if exists invites_insert_admin on public.invites;
revoke insert on public.invites from authenticated;
