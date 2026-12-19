-- Limits on stored phones (#55, review): push addresses only of the known push services, so the
-- `notify` function never sends requests to other hosts, and at most 10 phones per person (the
-- oldest saved drops out), so one account cannot fill the table.

-- Chrome/Android/Samsung (Google), Safari/iOS (Apple), Firefox (Mozilla), Edge (Microsoft).
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_known;
alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_known check (
    endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
  );

create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth_secret text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth_secret, language)
  values (v_user_id, p_endpoint, p_p256dh, p_auth_secret, p_language)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth_secret = excluded.auth_secret,
        language = excluded.language,
        updated_at = now();

  -- Keep the 10 most recently saved phones of the caller; older ones are phones no longer used
  -- (every app start saves the current phone again).
  delete from public.push_subscriptions s
  where s.user_id = v_user_id
    and s.id not in (
      select k.id
      from public.push_subscriptions k
      where k.user_id = v_user_id
      order by k.updated_at desc, k.created_at desc
      limit 10
    );
end;
$$;

comment on function public.save_push_subscription(text, text, text, text) is
  'Saves the caller''s push subscription for this phone (by push address, known push services '
  'only), or updates its keys and language; a push address used by someone else before moves to '
  'the caller. Keeps the caller''s 10 most recently saved phones.';

revoke execute on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
