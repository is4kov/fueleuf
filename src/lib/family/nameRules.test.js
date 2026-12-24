import { describe, expect, it } from 'vitest';

import {
  DISPLAY_NAME_MAX_LENGTH,
  FAMILY_NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
} from '../../constants/limits.js';
import { cleanName, displayNameField, familyNameField } from './nameRules.js';

/** The message key of the rule a name breaks, or null. */
const broken = (field, name) => field.safeParse(name).error?.issues[0].message ?? null;

describe('cleanName', () => {
  it.each([
    ['trims the ends', '  member-a ', 'member-a'],
    ['makes one space of many, tabs and no-break spaces', 'a  b\tc\u00A0\u00A0d', 'a b c d'],
    ['removes zero-width characters and direction marks', 'a\u200B\u202Eb\uFEFF', 'ab'],
    ['removes letters that show as nothing', '\u3164a\u2800', 'a'],
    ['joins a letter with its accent', 'e\u0301', '\u00E9'],
  ])('%s', (_what, typed, cleaned) => {
    expect(cleanName(typed)).toBe(cleaned);
  });
});

describe('name fields', () => {
  it.each([
    'member-a',
    'm1',
    '12',
    '\u0416\u0436',
    'a (b) #1',
    '<b>a</b>',
    '"a" & \'b\'',
    '\u00A9 a\u2122',
  ])('take letters, digits and symbols: %s', (name) => {
    expect(displayNameField.parse(name)).toBe(name);
    expect(familyNameField.parse(name)).toBe(name);
  });

  it.each([
    ['a car', 'a\u{1F697}'],
    ['a heart', 'a\u2764\uFE0F'],
    ['a flag', 'a\u{1F1FA}\u{1F1E6}'],
    ['a keycap', 'a1\uFE0F\u20E3'],
    ['a family joined with zero-width joiners', 'a\u{1F468}\u200D\u{1F469}'],
    ['only an emoji', '\u{1F697}'],
  ])('refuse emoji: %s', (_what, name) => {
    expect(broken(displayNameField, name)).toBe('emoji');
  });

  it.each(['...', '<>', '- -'])('refuse only symbols: %s', (name) => {
    expect(broken(displayNameField, name)).toBe('onlySymbols');
  });

  it('ask for a name when it is empty, blank or invisible', () => {
    for (const name of ['', '   ', '\u200B']) {
      expect(broken(displayNameField, name)).toBe('displayNameRequired');
      expect(broken(familyNameField, name)).toBe('familyNameRequired');
    }
  });

  it('keep the lengths', () => {
    expect(broken(displayNameField, 'x'.repeat(NAME_MIN_LENGTH - 1))).toBe('tooShort');
    for (const [field, max] of [
      [displayNameField, DISPLAY_NAME_MAX_LENGTH],
      [familyNameField, FAMILY_NAME_MAX_LENGTH],
    ]) {
      expect(broken(field, 'x'.repeat(NAME_MIN_LENGTH))).toBeNull();
      expect(broken(field, 'x'.repeat(max))).toBeNull();
      expect(broken(field, 'x'.repeat(max + 1))).toBe('tooLong');
    }
  });
});
