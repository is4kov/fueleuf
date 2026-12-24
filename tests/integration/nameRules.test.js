import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DISPLAY_NAME_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '../../src/constants/limits.js';
import { cleanName, familyNameField } from '../../src/lib/family/nameRules.js';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

const CAR_EMOJI = '\u{1F697}';

describe('name rules (#106)', () => {
  const admin = createAdminClient();
  let a;

  beforeAll(async () => {
    a = await createFamily('name-a');
  });

  afterAll(() => removeFamilies([a]));

  const renameSelf = (name) =>
    a.as.member
      .from('family_members')
      .update({ display_name: name })
      .eq('id', a.members.member)
      .select('display_name');
  const renameFamily = (name) =>
    a.as.admin.from('families').update({ name }).eq('id', a.family.id).select('name');

  it('names are cleaned before they are saved', async () => {
    const own = await renameSelf('  member \u200B b\u202E ');
    const family = await renameFamily('\tfamily \u00A0c ');

    expect(own.data).toEqual([{ display_name: 'member b' }]);
    expect(family.data).toEqual([{ name: 'family c' }]);
  });

  it('symbols are saved as typed, also when they look like code', async () => {
    for (const name of ['<b>a</b>', "'; drop--1", '{{a}} $& & "x"']) {
      expect((await renameSelf(name)).data).toEqual([{ display_name: name }]);
      expect((await renameFamily(name)).data).toEqual([{ name }]);
    }
  });

  it.each([
    ['blank', ' \u200B '],
    ['one character', 'x'],
    ['only symbols', '...'],
    ['an emoji', `a${CAR_EMOJI}`],
  ])('refuses a bad name: %s', async (_what, name) => {
    expect((await renameSelf(name)).error?.code).toBe(PG.CHECK_VIOLATION);
    expect((await renameFamily(name)).error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('keeps the longest lengths', async () => {
    expect((await renameSelf('x'.repeat(DISPLAY_NAME_MAX_LENGTH))).error).toBeNull();
    expect((await renameSelf('x'.repeat(DISPLAY_NAME_MAX_LENGTH + 1))).error?.code).toBe(
      PG.CHECK_VIOLATION,
    );
    expect((await renameFamily('x'.repeat(FAMILY_NAME_MAX_LENGTH))).error).toBeNull();
    expect((await renameFamily('x'.repeat(FAMILY_NAME_MAX_LENGTH + 1))).error?.code).toBe(
      PG.CHECK_VIOLATION,
    );
  });

  it('holds for scripts with the secret key too', async () => {
    const { error } = await admin
      .from('families')
      .update({ name: CAR_EMOJI })
      .eq('id', a.family.id);

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  /** The names the app and the database do not clean and judge the same way. */
  const disagreements = async (names) => {
    const wrong = [];
    for (let start = 0; start < names.length; start += 25) {
      await Promise.all(
        names.slice(start, start + 25).map(async (name) => {
          const cleaned = must(await admin.rpc('clean_name', { p_name: name }));
          const isAllowed = must(await admin.rpc('is_allowed_name', { p_name: cleaned }));
          const isSame =
            cleaned === cleanName(name) && isAllowed === familyNameField.safeParse(cleaned).success;
          if (!isSame) wrong.push([...name].map((char) => char.codePointAt(0).toString(16)));
        }),
      );
    }
    return wrong;
  };

  it('the app and the database agree on both sides of every emoji and invisible range', async () => {
    // Where the app's answer changes from one character to the next, both are asked about.
    const appAnswer = (char) => {
      const cleaned = cleanName(`a${char}b`);
      return `${cleaned} ${familyNameField.safeParse(cleaned).success}`.replace(char, '?');
    };
    const chars = new Set();
    let previous = null;
    let previousAnswer = null;
    for (let code = 1; code <= 0x10ffff; code += 1) {
      if (code === 0xd800) code = 0xe000; // surrogates are not characters
      const char = String.fromCodePoint(code);
      const answer = appAnswer(char);
      if (previous && answer !== previousAnswer) chars.add(previous).add(char);
      previous = char;
      previousAnswer = answer;
    }

    expect(chars.size).toBeGreaterThan(100);
    expect(await disagreements([...chars].map((char) => `a${char}b`))).toEqual([]);
  }, 60_000);

  it('the app and the database agree what a letter or digit is in common alphabets', async () => {
    // Names with nothing else in them: Latin, Greek, Cyrillic, punctuation, currency and math
    // signs. Rare letters added to Unicode lately may differ (the database's list is older).
    const names = [
      [0x20, 0x17f],
      [0x370, 0x4ff],
      [0x2010, 0x2027],
      [0x20a0, 0x20bf],
      [0x2200, 0x222b],
    ].flatMap(([first, last]) =>
      Array.from({ length: last - first + 1 }, (_, i) => `.${String.fromCodePoint(first + i)}.`),
    );

    expect(await disagreements(names)).toEqual([]);
  }, 60_000);

  it('the rule functions are not callable signed out', async () => {
    const anon = createPublicClient();

    for (const name of ['clean_name', 'is_allowed_name']) {
      const { error } = await anon.rpc(name, { p_name: 'member-a' });
      expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    }
  });
});
