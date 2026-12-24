/**
 * Rules for the names people type (#106): a member's own name and the family name. Used wherever
 * such a name is entered (new family, invite, Settings). The database repeats them for every
 * writer (`clean_name()`, `is_allowed_name()` and the length checks); change both together.
 * Symbols and emoji are allowed, so a name can look like code: always show it as plain text, never as HTML.
 */
import { z } from 'zod';

import {
  DISPLAY_NAME_MAX_LENGTH,
  FAMILY_NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
} from '../../constants/limits.js';

/** Control and zero-width characters, text direction marks and letters that show as nothing. */
const INVISIBLE = '(?!\\s)[\\p{Cc}\\p{Default_Ignorable_Code_Point}\\u2800\\uFFF9-\\uFFFB]|\\uFEFF';

/** Characters emoji are made of: symbol blocks and, from 1F000 on, the emoji blocks. */
const EMOJI_PART =
  '[\\u00A9\\u00AE\\u203C\\u2049\\u2122\\u2139\\u2190-\\u27FF\\u2900-\\u2BFF' +
  '\\u3030\\u303D\\u3297\\u3299\\u{1F000}-\\u{1FAFF}]';

/**
 * Finds invisible characters to remove. An emoji may need two of them: U+FE0F (shown in colour)
 * and U+200D (joins several into one, e.g. a family). A whole emoji is matched first, as group 1,
 * and kept; anywhere else the two are removed like the rest.
 */
const EMOJI_OR_INVISIBLE = new RegExp(
  `(${EMOJI_PART}\\uFE0F?(?:\\u200D${EMOJI_PART}\\uFE0F?)*|[#*0-9]\\uFE0F\\u20E3)|${INVISIBLE}`,
  'gu',
);

/**
 * An emoji on its own: the picture blocks, a few emoji from other blocks, or any symbol marked to
 * be shown in colour (U+FE0F). Not every symbol: an arrow or a copyright sign is none.
 */
const EMOJI =
  /[\u2600-\u27BF\u231A\u231B\u23E9-\u23F3\u25FD\u25FE\u2B1B\u2B1C\u2B50\u2B55\u{1F000}-\u{1FAFF}]|\uFE0F/u;

/** A letter of any alphabet or a digit. */
const LETTER_OR_DIGIT = /[\p{Alphabetic}0-9]/u;

/**
 * A typed name the way it is saved: no invisible characters (except inside an emoji), single
 * spaces, trimmed ends.
 * @param {string} name - the name as typed
 * @returns {string} the cleaned name
 */
export function cleanName(name) {
  // Letters are composed on both sides of the removal: composing turns a few symbols of the emoji
  // blocks into others, and removing a character can bring a letter and its accent together.
  // Cleaning a clean name changes nothing, so the database keeps what passed here.
  return name
    .normalize('NFC')
    .replace(EMOJI_OR_INVISIBLE, (_match, emoji) => emoji ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The first rule a cleaned name breaks. For the longest length a simple emoji counts as 2, a
 * combined one as more. Postgres counts a simple emoji as 1, so the database never refuses a name
 * that passed here for being too long. The shortest length is counted in whole characters, like in
 * Postgres: a rare letter that JavaScript stores as two units is still one.
 * @param {string} name - a cleaned name
 * @param {number} maxLength - most characters allowed
 * @returns {string | null} key under `common:names`, or null for a good name
 */
function brokenRule(name, maxLength) {
  // One emoji is enough for a name, also the few that count as one character.
  if (!EMOJI.test(name)) {
    if (!LETTER_OR_DIGIT.test(name)) return 'onlySymbols';
    if (Array.from(name).length < NAME_MIN_LENGTH) return 'tooShort';
  }
  if (name.length > maxLength) return 'tooLong';
  return null;
}

/**
 * Zod field for a name: cleans it, then checks the rules. Messages are keys under `common:names`,
 * translated by `NameField`.
 * @param {number} maxLength - most characters allowed
 * @param {string} requiredKey - message for an empty name
 * @returns {import('zod').ZodType<string>}
 */
const nameField = (maxLength, requiredKey) =>
  z
    .string()
    .transform(cleanName)
    .superRefine((name, context) => {
      const message = name === '' ? requiredKey : brokenRule(name, maxLength);
      if (message) context.addIssue({ code: 'custom', message });
    });

/** A member's own name. */
export const displayNameField = nameField(DISPLAY_NAME_MAX_LENGTH, 'displayNameRequired');

/** A family's name. */
export const familyNameField = nameField(FAMILY_NAME_MAX_LENGTH, 'familyNameRequired');
