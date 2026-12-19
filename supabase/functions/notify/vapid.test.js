import { Buffer } from 'node:buffer';

import { describe, expect, it } from 'vitest';

import { vapidKeysToJwk } from './vapid.js';

/** A throwaway key pair made for this test with `npx web-push generate-vapid-keys`. */
const PUBLIC_KEY =
  'BG-fujWGZxmNyXzVI2fZHxvdaCwzVH5VGjzHqQ_adbj6lF9mbdOHe2B5-NvEyX9anAYVWD1L30JKK_1mv7l4lR0';
const PRIVATE_KEY = 'dBl8Xv5VyocZo-njoP9jOh45MsP1TdP1B5dBeJsyKxI';

describe('vapidKeysToJwk', () => {
  it('turns the key pair into keys Web Crypto can sign and verify with', async () => {
    const { publicKey, privateKey } = vapidKeysToJwk(PUBLIC_KEY, PRIVATE_KEY);
    const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
    const sign = await crypto.subtle.importKey('jwk', privateKey, algorithm, false, ['sign']);
    const verify = await crypto.subtle.importKey('jwk', publicKey, algorithm, true, ['verify']);
    const data = new TextEncoder().encode('test');
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, sign, data);
    expect(
      await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verify, signature, data),
    ).toBe(true);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', verify));
    expect(Buffer.from(raw).toString('base64url')).toBe(PUBLIC_KEY);
  });

  it('refuses keys of the wrong form', () => {
    expect(() => vapidKeysToJwk(PRIVATE_KEY, PRIVATE_KEY)).toThrow();
    expect(() => vapidKeysToJwk(PUBLIC_KEY, PUBLIC_KEY)).toThrow();
  });
});
