-- Free expenses (#47). Something that cost nothing, such as a free warranty service, is recorded
-- on purpose with 0 money: `is_free` marks it. Money paid may now be 0 when the entry is free or
-- when fuel bonuses paid for it all (#36); a free entry has no money and no bonuses.

alter table public.expenses add column if not exists is_free boolean not null default false;

comment on column public.expenses.is_free is
  'True when the expense cost nothing (e.g. a free warranty service): amount_kop is 0, no bonuses.';

-- Something is paid, unless the entry is marked free.
alter table public.expenses drop constraint if exists expenses_paid_positive;
alter table public.expenses
  add constraint expenses_paid_positive
  check (is_free or amount_kop > 0 or coalesce(bonus_kop, 0) > 0);

-- A free entry is free: no money and no bonuses.
alter table public.expenses drop constraint if exists expenses_free_has_no_payment;
alter table public.expenses
  add constraint expenses_free_has_no_payment
  check (not is_free or (amount_kop = 0 and bonus_kop is null));

comment on column public.expenses.amount_kop is
  'Money paid, in minor units of currency (kopiyky for UAH); 0 only for a free entry (is_free) or '
  'when bonuses paid for it all.';

grant insert (is_free) on public.expenses to authenticated;
grant update (is_free) on public.expenses to authenticated;
