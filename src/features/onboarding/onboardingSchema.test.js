import { describe, expect, it } from 'vitest';

import { DISPLAY_NAME_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '../../constants/limits.js';
import { onboardingSchema } from './onboardingSchema.js';

describe('onboardingSchema', () => {
  it('trims both names', () => {
    expect(onboardingSchema.parse({ displayName: ' member-a ', familyName: ' family-b ' })).toEqual(
      {
        displayName: 'member-a',
        familyName: 'family-b',
      },
    );
  });

  it('rejects blank and too long names', () => {
    const result = onboardingSchema.safeParse({
      displayName: '   ',
      familyName: 'x'.repeat(FAMILY_NAME_MAX_LENGTH + 1),
    });
    expect(result.error.issues.map(({ path, message }) => [path[0], message])).toEqual([
      ['displayName', 'displayNameRequired'],
      ['familyName', 'tooLong'],
    ]);
  });

  it('accepts names at the limits', () => {
    expect(
      onboardingSchema.safeParse({
        displayName: 'x'.repeat(DISPLAY_NAME_MAX_LENGTH),
        familyName: 'x'.repeat(FAMILY_NAME_MAX_LENGTH),
      }).success,
    ).toBe(true);
  });
});
