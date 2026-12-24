-- Rules for the names people type (#106): a member's own name and the family name. The app checks
-- the same rules first (src/lib/family/nameRules.js); these make them hold for every writer.

-- Removes invisible characters (control and zero-width characters, text direction marks, blank
-- letters), composes letters written as letter + accent, turns any run of white space into one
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
          p_name,
          '['
          '\u0001-\u0008\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5'
          '\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF'
          '\uFFA0\uFFF0-\uFFFB\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0000-\U000E0FFF'
          ']',
          '',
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

-- The list is Unicode's Extended_Pictographic characters without the copyright, registered and
-- trademark signs, the keycap mark, and the whole emoji blocks from 1F000 on, so emoji added to
-- Unicode later are refused too. Any other symbol is allowed: the app shows names as plain text.
create or replace function public.is_allowed_name(p_name text)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  -- The collation is fixed so that "letter" means a letter of any alphabet on every server.
  select p_name collate "pg_catalog"."pg_c_utf8" ~ '[[:alnum:]]'
    and p_name !~ (
      '['
      '\u203C\u2049\u20E3\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF'
      '\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2604'
      '\u260E\u2611\u2614\u2615\u2618\u261D\u2620\u2622\u2623\u2626\u262A\u262E\u262F'
      '\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B'
      '\u267E\u267F\u2692-\u2697\u2699\u269B\u269C\u26A0\u26A1\u26A7\u26AA\u26AB'
      '\u26B0\u26B1\u26BD\u26BE\u26C4\u26C5\u26C8\u26CE\u26CF\u26D1\u26D3\u26D4\u26E9\u26EA'
      '\u26F0-\u26F5\u26F7-\u26FA\u26FD\u2702\u2705\u2708-\u270D\u270F\u2712\u2714\u2716'
      '\u271D\u2721\u2728\u2733\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757'
      '\u2763\u2764\u2795-\u2797\u27A1\u27B0\u27BF\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C'
      '\u2B50\u2B55\u3030\u303D\u3297\u3299\U0001F000-\U0001FAFF\U0001FC00-\U0001FFFD'
      ']'
    );
$$;

comment on function public.is_allowed_name(text) is
  'True when a name has at least one letter or digit and no emoji.';

revoke execute on function public.clean_name(text) from public;
revoke execute on function public.is_allowed_name(text) from public;
-- Triggers and checks run them as the person who saves the name. They only look at their argument.
grant execute on function public.clean_name(text) to authenticated, service_role;
grant execute on function public.is_allowed_name(text) to authenticated, service_role;
