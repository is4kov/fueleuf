-- Invite links for #8: a link works for 1 day (the owner's choice; the first version allowed 7)
-- and for max_uses people, 1 for now (one link per person). The use limit is data, not code: to
-- allow links for several people, change the default of max_uses (or let create_invite() take
-- it); accept_invite(), get_invite() and the app already count uses against it.
-- family_members.invite_id records who joined with which link. Links are created only by
-- create_invite(), which makes the token on the server, so the API loses its direct INSERT.

alter table public.invites
  add column if not exists max_uses integer not null default 1
    constraint invites_max_uses_positive check (max_uses >= 1);
alter table public.invites
  add column if not exists use_count integer not null default 0;
alter table public.invites drop constraint if exists invites_use_count_range;
alter table public.invites
  add constraint invites_use_count_range check (use_count between 0 and max_uses);
alter table public.invites
  add column if not exists is_used_up boolean generated always as (use_count >= max_uses) stored;

comment on column public.invites.max_uses is 'How many people can join with this link (1 = one link per person).';
comment on column public.invites.use_count is 'How many people have joined with this link.';
comment on column public.invites.is_used_up is 'True once use_count reaches max_uses: the link no longer works.';

alter table public.family_members
  add column if not exists invite_id uuid references public.invites (id) on delete set null;

comment on column public.family_members.invite_id is 'The invite link this member joined with (latest), null for the family creator.';

create index if not exists family_members_invite_id_idx on public.family_members (invite_id);

alter table public.invites alter column expires_at set default (now() + interval '1 day');

-- Links made under the 7-day rule are shortened to 1 day first, so the new check accepts them.
update public.invites
set expires_at = created_at + interval '1 day'
where expires_at > created_at + interval '1 day';

alter table public.invites drop constraint if exists invites_expires_within_7_days;
alter table public.invites drop constraint if exists invites_expires_within_1_day;
alter table public.invites
  add constraint invites_expires_within_1_day check (expires_at <= created_at + interval '1 day');

comment on table public.invites is 'Invite links of a family: hashed token, use limit (1 for now), 1-day expiry, revocable.';

-- Creating goes through create_invite() only.
drop policy if exists invites_insert_admin on public.invites;
revoke insert on public.invites from authenticated;
