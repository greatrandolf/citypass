/**
 * Web build of the Verifier: there is no secure device storage (`SecureStore.isAvailableAsync()`
 * is false on web), so PIN sign-in is unsupported and nothing is stored. Email and password stay.
 */
import type { DeviceCredentialStore } from './device-credential.types';

export { DEVICE_CREDENTIAL_KEY, type DeviceCredential, type DeviceCredentialStore } from './device-credential.types';

export const secureDeviceCredentialStore: DeviceCredentialStore = {
  async isSupported() {
    return false;
  },
  async load() {
    return null;
  },
  async save() {
    throw new Error('PIN sign-in is not available on the web.');
  },
  async clear() {
    // Nothing is stored on the web.
  },
};
