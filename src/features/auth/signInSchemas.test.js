import { describe, expect, it } from 'vitest';

import { codeSchema, emailSchema, normalizeCode } from './signInSchemas.js';

describe('normalizeCode', () => {
  it.each([
    ['123456', '123456'],
    ['123 456', '123456'],
    ['123-456', '123456'],
    ['Code: 123456', '123456'],
    ['12345678', '123456'],
    ['', ''],
  ])('%j becomes %j', (input, expected) => {
    expect(normalizeCode(input)).toBe(expected);
  });
});

describe('emailSchema', () => {
  it('accepts and trims a valid email', () => {
    expect(emailSchema.parse({ email: '  driver@example.com ' })).toEqual({
      email: 'driver@example.com',
    });
  });

  it.each([
    ['', 'form.emailRequired'],
    ['not-an-email', 'errors.emailInvalid'],
  ])('rejects %j with %s', (email, message) => {
    const result = emailSchema.safeParse({ email });
    expect(result.success).toBe(false);
    expect(result.error.issues[0].message).toBe(message);
  });
});

describe('codeSchema', () => {
  it('accepts six digits, spaces stripped', () => {
    expect(codeSchema.parse({ code: '123 456' })).toEqual({ code: '123456' });
  });

  it('rejects fewer than six digits', () => {
    const result = codeSchema.safeParse({ code: '12345' });
    expect(result.error.issues[0].message).toBe('form.codeLength');
  });
});
