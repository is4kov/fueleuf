import { z } from 'zod';

import { DISPLAY_NAME_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '../../constants/limits.js';

/** Creating a family: both names trimmed, not empty, within the database limits. Messages are `onboarding` keys. */
export const onboardingSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'form.displayNameRequired')
    .max(DISPLAY_NAME_MAX_LENGTH, 'form.tooLong'),
  familyName: z
    .string()
    .trim()
    .min(1, 'form.familyNameRequired')
    .max(FAMILY_NAME_MAX_LENGTH, 'form.tooLong'),
});
