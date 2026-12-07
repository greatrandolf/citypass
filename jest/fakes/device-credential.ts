/** TEST-ONLY in-memory device credential store (replaces expo-secure-store in Jest). */
import type { DeviceCredential, DeviceCredentialStore } from '@/services/device-credential.types';

export type FakeDeviceCredentialStore = DeviceCredentialStore & {
  /** What is stored now (null when empty). */
  __value(): DeviceCredential | null;
  __setSupported(supported: boolean): void;
  __reset(): void;
};

export function createFakeDeviceCredentialStore(): FakeDeviceCredentialStore {
  let value: DeviceCredential | null = null;
  let supported = true;
  return {
    __value: () => (value ? { ...value } : null),
    __setSupported(next) {
      supported = next;
    },
    __reset() {
      value = null;
      supported = true;
    },
    async isSupported() {
      return supported;
    },
    async load() {
      return value ? { ...value } : null;
    },
    async save(credential) {
      if (!supported) throw new Error('unsupported');
      value = { ...credential };
    },
    async clear() {
      value = null;
    },
  };
}
