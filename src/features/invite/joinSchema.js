import { z } from 'zod';

import { DISPLAY_NAME_MAX_LENGTH } from '../../constants/limits.js';

/** Joining a family: the person's own name, trimmed, within the database limit. Messages are `invite` keys. */
export const joinSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'form.displayNameRequired')
    .max(DISPLAY_NAME_MAX_LENGTH, 'form.tooLong'),
});
