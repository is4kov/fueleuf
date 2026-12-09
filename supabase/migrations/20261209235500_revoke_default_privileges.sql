-- Nothing in `public` is granted to API roles automatically: every migration grants privileges on
-- its own objects explicitly, next to its RLS policies (see .claude/rules/migrations.md).
-- Matches the hosted project's default (new tables are not exposed to the Data API) and removes
-- the TRUNCATE, REFERENCES, TRIGGER and MAINTAIN it still gave on new tables (TRUNCATE ignores RLS).
-- Idempotent: revoking a privilege that is not granted does nothing.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

-- health_check() was created before this migration: the local database gave service_role
-- EXECUTE through the old defaults, the hosted one did not. Grant it explicitly on both.
grant execute on function public.health_check() to service_role;
