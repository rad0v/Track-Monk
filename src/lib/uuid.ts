import * as Crypto from 'expo-crypto';

/** RFC 4122 v4 UUID. Every local record gets one at creation time. */
export function uuid(): string {
  const webCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (webCrypto?.randomUUID) return webCrypto.randomUUID();
  return Crypto.randomUUID();
}
