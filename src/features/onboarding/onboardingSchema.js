import { z } from 'zod';

import { displayNameField, familyNameField } from '../../lib/family/nameRules.js';

/** Creating a family: the person's own name and the family's name, by the shared name rules. */
export const onboardingSchema = z.object({
  displayName: displayNameField,
  familyName: familyNameField,
});
