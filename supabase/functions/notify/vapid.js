/**
 * The app's push keys (VAPID) as `npx web-push generate-vapid-keys` prints them (base64url: the
 * public key is the 65-byte uncompressed P-256 point, the private key the 32-byte scalar), turned
 * into the JSON Web Keys that Web Crypto imports. Plain JavaScript, tested by Vitest.
 */

/**
 * @param {string} base64url
 * @returns {Uint8Array}
 */
function fromBase64Url(base64url) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * @param {string} publicKey - base64url, 65 bytes starting with 0x04
 * @param {string} privateKey - base64url, 32 bytes
 * @returns {{ publicKey: JsonWebKey, privateKey: JsonWebKey }}
 * @throws when a key has the wrong length or form
 */
export function vapidKeysToJwk(publicKey, privateKey) {
  const point = fromBase64Url(publicKey);
  const scalar = fromBase64Url(privateKey);
  if (point.length !== 65 || point[0] !== 4 || scalar.length !== 32) {
    throw new Error(
      'VAPID keys must be a base64url P-256 key pair (npx web-push generate-vapid-keys)',
    );
  }
  const x = toBase64Url(point.slice(1, 33));
  const y = toBase64Url(point.slice(33, 65));
  const base = { kty: 'EC', crv: 'P-256', x, y, ext: true };
  return {
    publicKey: { ...base, key_ops: ['verify'] },
    privateKey: { ...base, d: toBase64Url(scalar), key_ops: ['sign'] },
  };
}
