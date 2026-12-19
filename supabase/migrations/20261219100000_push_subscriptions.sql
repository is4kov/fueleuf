-- Phones that want push notifications (#55): one row per phone (its push address, `endpoint`),
-- owned by the person signed in on it. The app writes rows only through save_push_subscription()
-- and delete_push_subscription(), so a phone handed to someone else moves to them in one step.
-- The keys are the phone's public encryption keys from the browser, not secrets of ours.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null
    constraint push_subscriptions_endpoint_key unique
    constraint push_subscriptions_endpoint_https check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh text not null constraint push_subscriptions_p256dh_length check (char_length(p256dh) between 1 and 200),
  auth_secret text not null constraint push_subscriptions_auth_secret_length check (char_length(auth_secret) between 1 and 100),
  -- The app language on that phone (e.g. uk-UA): notifications are written in it.
  language text not null constraint push_subscriptions_language_length check (char_length(language) between 2 and 35),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.push_subscriptions is
  'Phones that receive push notifications, one per push address, owned by the person signed in there.';

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.push_subscriptions to authenticated;
-- The sending Edge Function reads the rows and removes phones that stopped accepting pushes.
grant select, delete on public.push_subscriptions to service_role;
