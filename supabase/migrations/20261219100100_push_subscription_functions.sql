-- Saving and removing this phone's push subscription (#55). SECURITY DEFINER because the API has
-- no INSERT/UPDATE on push_subscriptions: a push address belongs to one person at a time, and when
-- someone else signs in on the phone the row moves to them (their RLS could not touch the old row).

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
end;
$$;

comment on function public.save_push_subscription(text, text, text, text) is
  'Saves the caller''s push subscription for this phone (by push address), or updates its keys and '
  'language; a push address used by someone else before moves to the caller.';

revoke execute on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = ''
as $$
  -- RLS lets the caller delete only their own row; someone else's address is left alone.
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

comment on function public.delete_push_subscription(text) is
  'Removes the caller''s push subscription with this push address (RLS: own rows only).';

revoke execute on function public.delete_push_subscription(text) from public;
grant execute on function public.delete_push_subscription(text) to authenticated;
