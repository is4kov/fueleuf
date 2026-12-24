-- Applies the name rules (#106) to every family and member, whoever writes the row: names are
-- cleaned before they are saved, then checked. A family name has 2 to 20 characters, a member's
-- name 2 to 16; both need a letter or a digit and take no emoji.

create or replace function public.clean_name_column()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_table_name = 'families' then
    new.name := public.clean_name(new.name);
  else
    new.display_name := public.clean_name(new.display_name);
  end if;
  return new;
end;
$$;

comment on function public.clean_name_column() is
  'Trigger: cleans the name of a family or a member before it is checked and saved.';

revoke execute on function public.clean_name_column() from public;

drop trigger if exists clean_name on public.families;
create trigger clean_name
  before insert or update of name on public.families
  for each row execute function public.clean_name_column();

drop trigger if exists clean_name on public.family_members;
create trigger clean_name
  before insert or update of display_name on public.family_members
  for each row execute function public.clean_name_column();

alter table public.families drop constraint if exists families_name_length;
alter table public.families
  add constraint families_name_length check (char_length(name) between 2 and 20);
alter table public.families drop constraint if exists families_name_allowed;
alter table public.families
  add constraint families_name_allowed check (public.is_allowed_name(name));

alter table public.family_members drop constraint if exists family_members_display_name_length;
alter table public.family_members
  add constraint family_members_display_name_length check (char_length(display_name) between 2 and 16);
alter table public.family_members drop constraint if exists family_members_display_name_allowed;
alter table public.family_members
  add constraint family_members_display_name_allowed check (public.is_allowed_name(display_name));
