/**
 * The check-in `clientRequestId` (plan M11): a UUID v4 from `expo-crypto` (`Crypto.randomUUID()`,
 * SDK 58, cryptographically secure). Hermes has no guaranteed `crypto.randomUUID`, and the server
 * requires a UUID v4.
 */
import * as Crypto from 'expo-crypto';

export function newRequestId(): string {
  return Crypto.randomUUID();
}
