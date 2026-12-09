/**
 * Tokens for the newsletter links, with Web Crypto only (the Worker has no npm dependencies).
 *
 * - The confirmation token is random, mailed once, and kept only as its SHA-256 hash.
 * - The unsubscribe token is an HMAC of the address under NEWSLETTER_SECRET, so every post can
 *   carry the link again without the token ever being stored. Only its hash is kept, to find the
 *   row it belongs to.
 */

const encoder = new TextEncoder();

const toHex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

export const sha256 = async (text: string): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

/** 32 random bytes, safe in a URL. */
export const randomToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export const unsubscribeToken = async (secret: string, email: string): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(email))));
};
