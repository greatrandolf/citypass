/** Shared by `device-credential.ts` (native, SecureStore) and `device-credential.web.ts` (unsupported). */
export const DEVICE_CREDENTIAL_KEY = 'citypass.device.v1';

/** What an enrolled phone keeps: the server-issued device ID and secret, plus names for the welcome screen. */
export type DeviceCredential = {
  uid: string;
  deviceId: string;
  deviceSecret: string;
  name: string;
  email: string;
};

export type DeviceCredentialStore = {
  /** SecureStore is available (Android/iOS only, per the SDK 58 docs). */
  isSupported(): Promise<boolean>;
  load(): Promise<DeviceCredential | null>;
  save(credential: DeviceCredential): Promise<void>;
  clear(): Promise<void>;
};
