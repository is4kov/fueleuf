-- Creating a family (#7). The API has no INSERT on families or family_members, so the first person
-- creates the family through this function and becomes its admin in the same transaction.
-- One family per person for now (index family_members_one_active_family_idx): a caller who is
-- already an active member somewhere is refused.

create or replace function public.create_family(p_family_name text, p_display_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_family_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to create a family' using errcode = '42501';
  end if;

  -- A clear error for the usual case. Two calls at once both pass this check, but the unique index
  -- family_members_one_active_family_idx then refuses the second member row (also 23505), which
  -- rolls back its family too.
  if exists (
    select 1 from public.family_members m where m.user_id = v_user_id and m.is_active
  ) then
    raise exception 'Already a member of a family' using errcode = '23505';
  end if;

  -- Length checks on the tables reject empty or too long names (check_violation, 23514).
  insert into public.families (name)
  values (btrim(p_family_name))
  returning id into v_family_id;

  insert into public.family_members (family_id, user_id, display_name, role)
  values (v_family_id, v_user_id, btrim(p_display_name), 'admin');

  return v_family_id;
end;
$$;

comment on function public.create_family(text, text) is
  'Creates a family and makes the caller its admin. Refused if the caller is already an active member of a family.';

revoke execute on function public.create_family(text, text) from public;
grant execute on function public.create_family(text, text) to authenticated, service_role;
