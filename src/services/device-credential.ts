/**
 * This phone's PIN sign-in credential in `expo-secure-store` (Keychain / Android Keystore), as one
 * JSON value under `citypass.device.v1`. Stored with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, so it
 * never moves to another device through a backup. Holds the server-issued device ID and secret and
 * the account's name/email for the welcome screen. The PIN is never stored. Web: `.web.ts`.
 */
import * as SecureStore from 'expo-secure-store';

import { DEVICE_CREDENTIAL_KEY, type DeviceCredential, type DeviceCredentialStore } from './device-credential.types';

export { DEVICE_CREDENTIAL_KEY, type DeviceCredential, type DeviceCredentialStore } from './device-credential.types';

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

function isCredential(value: unknown): value is DeviceCredential {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return ['uid', 'deviceId', 'deviceSecret', 'name', 'email'].every((k) => typeof v[k] === 'string') && !!v.deviceSecret;
}

export const secureDeviceCredentialStore: DeviceCredentialStore = {
  async isSupported() {
    try {
      return await SecureStore.isAvailableAsync();
    } catch {
      return false;
    }
  },
  async load() {
    const raw = await SecureStore.getItemAsync(DEVICE_CREDENTIAL_KEY, OPTIONS);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isCredential(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  async save(credential) {
    await SecureStore.setItemAsync(DEVICE_CREDENTIAL_KEY, JSON.stringify(credential), OPTIONS);
  },
  async clear() {
    await SecureStore.deleteItemAsync(DEVICE_CREDENTIAL_KEY, OPTIONS);
  },
};
