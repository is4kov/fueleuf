import { describe, expect, it } from 'vitest';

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
    const result = onboardingSchema.safeParse({ displayName: '   ', familyName: 'x'.repeat(101) });
    expect(result.error.issues.map(({ path, message }) => [path[0], message])).toEqual([
      ['displayName', 'form.displayNameRequired'],
      ['familyName', 'form.tooLong'],
    ]);
  });

  it('accepts names at the limits', () => {
    expect(
      onboardingSchema.safeParse({ displayName: 'x'.repeat(50), familyName: 'x'.repeat(100) })
        .success,
    ).toBe(true);
  });
});
