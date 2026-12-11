-- Tires and wheels get their own expense category (#48): buying tires or wheels, seasonal tire
-- changes and tire storage come up far more often than other maintenance. Placed right after
-- maintenance; the label lives in the locale files (`expenseCategories.tires_wheels`).

insert into public.expense_categories (key, sort_order)
values ('tires_wheels', 25)
on conflict (key) do update set sort_order = excluded.sort_order;
