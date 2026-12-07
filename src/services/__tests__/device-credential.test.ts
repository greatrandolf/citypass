/** UA30: the credential lives only in expo-secure-store, device-only; the web build is unsupported. */
import * as SecureStore from 'expo-secure-store';

import { DEVICE_CREDENTIAL_KEY, secureDeviceCredentialStore } from '@/services/device-credential';
import { secureDeviceCredentialStore as webStore } from '@/services/device-credential.web';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY_CONST',
    isAvailableAsync: jest.fn(async () => true),
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const CREDENTIAL = { uid: 'u1', deviceId: 'd'.repeat(32), deviceSecret: 'S'.repeat(43), name: 'QA', email: 'qa@example.test' };
const OPTIONS = { keychainAccessible: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY_CONST' };

describe('secureDeviceCredentialStore', () => {
  it('stores one JSON value under citypass.device.v1, device-only', async () => {
    expect(DEVICE_CREDENTIAL_KEY).toMatch(/^[A-Za-z0-9._-]+$/);
    await secureDeviceCredentialStore.save(CREDENTIAL);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('citypass.device.v1', JSON.stringify(CREDENTIAL), OPTIONS);
    expect(await secureDeviceCredentialStore.load()).toEqual(CREDENTIAL);
    await secureDeviceCredentialStore.clear();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('citypass.device.v1', OPTIONS);
    expect(await secureDeviceCredentialStore.load()).toBeNull();
    expect(await secureDeviceCredentialStore.isSupported()).toBe(true);
  });

  it('ignores a corrupt value', async () => {
    await SecureStore.setItemAsync(DEVICE_CREDENTIAL_KEY, '{"uid":1}');
    expect(await secureDeviceCredentialStore.load()).toBeNull();
    await SecureStore.setItemAsync(DEVICE_CREDENTIAL_KEY, 'not json');
    expect(await secureDeviceCredentialStore.load()).toBeNull();
  });

  it('the web build reports unsupported and stores nothing', async () => {
    expect(await webStore.isSupported()).toBe(false);
    expect(await webStore.load()).toBeNull();
    await expect(webStore.save(CREDENTIAL)).rejects.toThrow();
  });
});
