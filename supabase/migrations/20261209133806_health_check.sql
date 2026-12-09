-- Health check: proves migrations run locally, in CI and on the hosted project.
-- Callable with the publishable key; returns no data, only `true`.
-- Used by the integration tests; the backup workflow (#18) can reuse it.

create or replace function public.health_check()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;

comment on function public.health_check() is 'Returns true when the API and database are reachable.';

grant execute on function public.health_check() to anon, authenticated;
