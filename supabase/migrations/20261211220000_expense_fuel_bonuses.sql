-- Fuel paid with gas station bonuses (#36). A fill-up can be paid partly or fully with loyalty
-- bonuses, so the money paid (`amount_kop`) may be lower than the fuel's value, or 0.
-- `bonus_kop` is the value of the bonuses spent, in kopiyky; null when none were used.
-- Fuel entries only for now. Bonuses earned are not tracked.

alter table public.expenses add column if not exists bonus_kop bigint;

comment on column public.expenses.bonus_kop is
  'Bonuses spent on this fill-up, in minor units (kopiyky); null when none. Fuel entries only. '
  'Not part of amount_kop: money paid + bonuses = value of the fuel.';

-- Bonuses are above 0 when given, and only on fuel entries.
alter table public.expenses drop constraint if exists expenses_bonus_kop_positive;
alter table public.expenses
  add constraint expenses_bonus_kop_positive check (bonus_kop > 0);

alter table public.expenses drop constraint if exists expenses_bonus_fuel_only;
alter table public.expenses
  add constraint expenses_bonus_fuel_only check (bonus_kop is null or category_key = 'fuel');

-- Money paid may now be 0, but only when bonuses paid for the rest: something is always paid.
alter table public.expenses drop constraint if exists expenses_amount_kop_positive;
alter table public.expenses drop constraint if exists expenses_amount_kop_non_negative;
alter table public.expenses
  add constraint expenses_amount_kop_non_negative check (amount_kop >= 0);

alter table public.expenses drop constraint if exists expenses_paid_positive;
alter table public.expenses
  add constraint expenses_paid_positive check (amount_kop > 0 or coalesce(bonus_kop, 0) > 0);

comment on column public.expenses.amount_kop is
  'Money paid, in minor units of currency (kopiyky for UAH); 0 only when bonuses paid for it all.';

-- Members write the new column like the other fuel fields.
grant insert (bonus_kop) on public.expenses to authenticated;
grant update (bonus_kop) on public.expenses to authenticated;
