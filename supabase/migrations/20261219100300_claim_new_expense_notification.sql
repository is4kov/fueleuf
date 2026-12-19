-- Who gets the "new expense" notification (#55). Called only by the sending Edge Function (service
-- role) with the id of the person who asked (from their verified sign-in). It sends nothing itself:
-- it marks the notification as sent and returns one row per phone to notify, with what the text
-- needs. Nothing comes back (and nothing is marked) unless the caller added the expense, it is not
-- deleted and was added within the last hour; a second call for the same expense returns nothing.
-- Recipients: active members who drive the expense's car, except its author, on every phone they
-- turned notifications on.

create or replace function public.claim_new_expense_notification(p_expense_id uuid, p_caller_id uuid)
returns table (
  endpoint text,
  p256dh text,
  auth_secret text,
  language text,
  vehicle_id uuid,
  vehicle_name text,
  author_name text,
  category_key text,
  amount_minor bigint,
  bonus_minor bigint,
  is_free boolean,
  currency char(3)
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_expense public.expenses%rowtype;
begin
  select e.* into v_expense
  from public.expenses e
  where e.id = p_expense_id
    and e.created_by = p_caller_id
    and e.deleted_at is null
    and e.created_at > now() - interval '1 hour';

  if not found then
    return;
  end if;

  insert into public.sent_notifications (kind, subject_id)
  values ('new_expense', p_expense_id)
  on conflict do nothing;

  if not found then
    return;
  end if;

  return query
  select s.endpoint, s.p256dh, s.auth_secret, s.language,
         v.id, v.name, author.display_name,
         v_expense.category_key, v_expense.amount_minor, v_expense.bonus_minor,
         v_expense.is_free, v_expense.currency
  from public.vehicles v
  join public.vehicle_drivers d on d.vehicle_id = v.id
  join public.family_members m on m.id = d.member_id and m.is_active and m.user_id <> p_caller_id
  join public.push_subscriptions s on s.user_id = m.user_id
  left join public.family_members author
    on author.family_id = v_expense.family_id and author.user_id = p_caller_id
  where v.id = v_expense.vehicle_id;
end;
$$;

comment on function public.claim_new_expense_notification(uuid, uuid) is
  'Marks the new-expense notification as sent and returns the phones to notify (the car''s other '
  'active drivers) with the text values; empty unless the caller added the expense within the last '
  'hour and it was not notified before. Service role only.';

revoke execute on function public.claim_new_expense_notification(uuid, uuid) from public;
grant execute on function public.claim_new_expense_notification(uuid, uuid) to service_role;
