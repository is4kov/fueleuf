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

  it.each(['\u2329\uFE0F', '\u2ADC\uFE0F', 'e\u200B\u0301', 'a\u{1F697}\u200D'])(
    'changes nothing the second time: %s',
    (typed) => {
      expect(cleanName(cleanName(typed))).toBe(cleanName(typed));
    },
  );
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
    ['a heart in colour', 'a\u2764\uFE0F'],
    ['a flag', 'a\u{1F1FA}\u{1F1E6}'],
    ['a keycap', '1\uFE0F\u20E3'],
    ['a skin tone', 'a\u{1F44D}\u{1F3FD}'],
    ['a family joined into one', 'a\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'],
    ['a joined emoji with a colour mark inside', 'a\u2764\uFE0F\u200D\u{1F525}'],
  ])('take emoji unchanged: %s', (_what, name) => {
    expect(displayNameField.parse(name)).toBe(name);
  });

  it('remove the invisible parts of an emoji anywhere else', () => {
    expect(displayNameField.parse('a\u200Db\uFE0F c1\uFE0F')).toBe('ab c1');
    expect(displayNameField.parse('a\u{1F697}\u200D')).toBe('a\u{1F697}');
  });

  it('count a simple emoji as two characters', () => {
    const emoji = '\u{1F697}';
    const letters = 'x'.repeat(DISPLAY_NAME_MAX_LENGTH - 2);
    expect(broken(displayNameField, `${letters}${emoji}`)).toBeNull();
    expect(broken(displayNameField, `x${letters}${emoji}`)).toBe('tooLong');
  });

  it.each(['...', '<>', '- -', '\u2192\u2192', '\u00A9\u00A9'])(
    'refuse only symbols: %s',
    (name) => {
      expect(broken(displayNameField, name)).toBe('onlySymbols');
    },
  );

  it.each(['\u{1F697}', '\u26FD', '\u2764\uFE0F', '\u00A9\uFE0F', '\u{1F1FA}\u{1F1E6}'])(
    'take one emoji as the whole name: %s',
    (name) => {
      expect(displayNameField.parse(name)).toBe(name);
      expect(familyNameField.parse(name)).toBe(name);
    },
  );

  it('ask for a name when it is empty, blank or invisible', () => {
    for (const name of ['', '   ', '\u200B']) {
      expect(broken(displayNameField, name)).toBe('displayNameRequired');
      expect(broken(familyNameField, name)).toBe('familyNameRequired');
    }
  });

  it('refuse one letter that JavaScript stores as two units', () => {
    expect(broken(displayNameField, '\u{20BB7}')).toBe('tooShort');
    expect(broken(displayNameField, '\u{20BB7}\u{20BB7}')).toBeNull();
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
