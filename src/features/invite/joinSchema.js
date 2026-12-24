import { z } from 'zod';

import { displayNameField } from '../../lib/family/nameRules.js';

/** Joining a family: the person's own name, by the shared name rules. */
export const joinSchema = z.object({ displayName: displayNameField });
