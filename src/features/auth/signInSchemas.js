import { z } from 'zod';

import { SIGN_IN_CODE_LENGTH } from '../../constants/limits.js';

/**
 * Keeps only the digits of a typed or pasted code, at most `SIGN_IN_CODE_LENGTH` of them, so
 * "123 456", "123-456" or a pasted code with a word in front of it all become "123456".
 * @param {string} value - raw input
 * @returns {string} the digits
 */
export function normalizeCode(value) {
  return value.replace(/\D/g, '').slice(0, SIGN_IN_CODE_LENGTH);
}

/** Email step. Messages are `auth` locale keys. */
export const emailSchema = z.object({
  email: z.string().trim().min(1, 'form.emailRequired').pipe(z.email('errors.emailInvalid')),
});

/** Email step for a new email: the access password is needed too (#29). */
export const emailWithAccessPasswordSchema = emailSchema.extend({
  accessPassword: z.string().trim().min(1, 'form.accessPasswordRequired'),
});

/** Code step: exactly six digits after normalising. Messages are `auth` locale keys. */
export const codeSchema = z.object({
  code: z
    .string()
    .transform(normalizeCode)
    .pipe(z.string().length(SIGN_IN_CODE_LENGTH, 'form.codeLength')),
});
