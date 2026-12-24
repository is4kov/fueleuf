/**
 * Rules for the names people type (#106): a member's own name and the family name. Used wherever
 * such a name is entered (new family, invite, Settings). The database repeats them for every
 * writer (`clean_name()`, `is_allowed_name()` and the length checks); change both together.
 * Symbols are allowed, so a name can look like code: always show it as plain text, never as HTML.
 */
import { z } from 'zod';

import {
  DISPLAY_NAME_MAX_LENGTH,
  FAMILY_NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
} from '../../constants/limits.js';

/** Control and zero-width characters, text direction marks and letters that show as nothing. */
const INVISIBLE = /(?!\s)[\p{Cc}\p{Default_Ignorable_Code_Point}\u2800\uFFF9-\uFFFB]|\uFEFF/gu;

/**
 * Emoji, without the copyright, registered and trademark signs. The two ranges are the emoji
 * blocks, so emoji added to Unicode later count too; U+20E3 is the keycap mark.
 */
const EMOJI =
  /(?![\u00A9\u00AE\u2122])[\p{Extended_Pictographic}\u20E3\u{1F000}-\u{1FAFF}\u{1FC00}-\u{1FFFD}]/u;

/** A letter of any alphabet or a digit. */
const LETTER_OR_DIGIT = /[\p{Alphabetic}0-9]/u;

/**
 * A typed name the way it is saved: no invisible characters, single spaces, trimmed ends.
 * @param {string} name - the name as typed
 * @returns {string} the cleaned name
 */
export function cleanName(name) {
  return name.replace(INVISIBLE, '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/**
 * The first rule a cleaned name breaks.
 * @param {string} name - a cleaned name
 * @param {number} maxLength - most characters allowed
 * @returns {string | null} key under `common:names`, or null for a good name
 */
function brokenRule(name, maxLength) {
  // Counted like Postgres does: a character outside the basic plane is one, not two.
  const { length } = Array.from(name);
  if (EMOJI.test(name)) return 'emoji';
  if (!LETTER_OR_DIGIT.test(name)) return 'onlySymbols';
  if (length < NAME_MIN_LENGTH) return 'tooShort';
  if (length > maxLength) return 'tooLong';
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
