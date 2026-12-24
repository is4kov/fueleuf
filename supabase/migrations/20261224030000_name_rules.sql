-- Rules for the names people type (#106): a member's own name and the family name. The app checks
-- the same rules first (src/lib/family/nameRules.js); these make them hold for every writer.

-- Removes invisible characters (control and zero-width characters, text direction marks, blank
-- letters; not those inside an emoji), composes letters written as letter + accent (before and after
-- the removal, so that cleaning a clean name changes nothing), turns any run of white space into one
-- space and trims the ends.
create or replace function public.clean_name(p_name text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      normalize(
        regexp_replace(
          normalize(p_name, nfc),
          -- Group 1, kept: a whole emoji. It may need two invisible characters, FE0F (shown in
          -- colour) and 200D (joins several into one); anywhere else they are removed too.
          '('
          '[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2190-\u27FF\u2900-\u2BFF\u3030\u303D\u3297\u3299\U0001F000-\U0001FAFF]'
          '\uFE0F?'
          '(?:\u200D'
          '[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2190-\u27FF\u2900-\u2BFF\u3030\u303D\u3297\u3299\U0001F000-\U0001FAFF]'
          '\uFE0F?)*'
          '|[#*0-9]\uFE0F\u20E3'
          ')|['
          '\u0001-\u0008\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5'
          '\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF'
          '\uFFA0\uFFF0-\uFFFB\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0000-\U000E0FFF'
          ']',
          '\1',
          'g'
        ),
        nfc
      ),
      '[\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+',
      ' ',
      'g'
    )
  );
$$;

comment on function public.clean_name(text) is
  'A typed name without invisible characters, repeated spaces and spaces at the ends.';

-- One emoji is enough for a name. Without an emoji, a name needs a letter or a digit and at least 2
-- characters. Any other symbol is allowed next to them: the app shows names as plain text.
create or replace function public.is_allowed_name(p_name text)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  -- Emoji: the picture blocks, a few emoji from other blocks, or any symbol marked to be shown in
  -- colour (FE0F). The collation is fixed so that "letter" means a letter of any alphabet on every
  -- server.
  select p_name ~ (
      '[\u2600-\u27BF\u231A\u231B\u23E9-\u23F3\u25FD\u25FE\u2B1B\u2B1C\u2B50\u2B55'
      '\U0001F000-\U0001FAFF\uFE0F]'
    )
    or (
      char_length(p_name) >= 2
      and p_name collate "pg_catalog"."pg_c_utf8" ~ '[[:alnum:]]'
    );
$$;

comment on function public.is_allowed_name(text) is
  'True when a name has an emoji, or a letter or digit and at least 2 characters.';

revoke execute on function public.clean_name(text) from public;
revoke execute on function public.is_allowed_name(text) from public;
-- Triggers and checks run them as the person who saves the name. They only look at their argument.
grant execute on function public.clean_name(text) to authenticated, service_role;
grant execute on function public.is_allowed_name(text) to authenticated, service_role;
