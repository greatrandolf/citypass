/**
 * Firebase web config and runtime switches, read only from `EXPO_PUBLIC_*` env vars.
 *
 * Each variable is referenced as a literal `process.env.EXPO_PUBLIC_…` expression because Expo
 * inlines only static references at build time (dynamic `process.env[name]` is undefined in the app).
 * The values are public client identifiers, not secrets.
 */
import type { FirebaseOptions } from 'firebase/app';
import Constants from 'expo-constants';
import { Platform, TurboModuleRegistry, type TurboModule } from 'react-native';

/** Region of every CityPass callable (see citypass-backend README). */
export const FUNCTIONS_REGION = 'asia-southeast1';

export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, storage: 9199, functions: 5001 } as const;

type RequiredKey = 'apiKey' | 'authDomain' | 'projectId' | 'storageBucket' | 'messagingSenderId' | 'appId';

function rawConfig(): Record<RequiredKey, string | undefined> {
  return {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  };
}

const ENV_NAMES: Record<RequiredKey, string> = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  storageBucket: 'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
};

/** Builds the config from a raw record; throws a developer-facing error naming every missing variable. */
export function parseFirebaseConfig(raw: Record<RequiredKey, string | undefined>): FirebaseOptions {
  const missing = (Object.keys(ENV_NAMES) as RequiredKey[]).filter((k) => !raw[k]?.trim()).map((k) => ENV_NAMES[k]);
  if (missing.length > 0) {
    throw new Error(
      `Firebase is not configured. Set ${missing.join(', ')} in citypass/.env (see .env.example), then restart Metro.`,
    );
  }
  const config = Object.fromEntries((Object.keys(raw) as RequiredKey[]).map((k) => [k, raw[k]?.trim()]));
  return config as FirebaseOptions;
}

export function readFirebaseConfig(): FirebaseOptions {
  return parseFirebaseConfig(rawConfig());
}

/** `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1` connects every SDK to the local emulators. */
export function emulatorsEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS === '1';
}

/** Loopback names: Metro reached over USB through adb reverse. */
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Host part of Metro's `hostUri` (`192.168.1.45:8081` → `192.168.1.45`), or undefined. */
function hostOf(hostUri: string | undefined): string | undefined {
  const host = hostUri?.trim().replace(/:\d+$/, '');
  return host ? host : undefined;
}

/** `host:port` of an http(s) bundle URL (`http://localhost:8083/index.bundle?…` → `localhost:8083`). */
function hostUriOfBundle(bundleUrl: string | undefined): string | undefined {
  return bundleUrl?.match(/^https?:\/\/([^/?#]+)/)?.[1];
}

/**
 * URL the JS bundle was loaded from (React Native's `SourceCode` module, the same one
 * `getDevServer()` reads). Available in every native build, unlike Expo's `hostUri`, which a build
 * without expo-dev-client leaves out of its embedded app config.
 */
function readBundleUrl(): string | undefined {
  try {
    const sourceCode = TurboModuleRegistry.get<{ getConstants(): { scriptURL?: string } } & TurboModule>('SourceCode');
    return sourceCode?.getConstants().scriptURL;
  } catch {
    return undefined;
  }
}

/**
 * Picks the emulator host. Order:
 * 1. `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST`, if set.
 * 2. Web: 127.0.0.1 (the browser runs on the computer).
 * 3. Native, Metro on a LAN address (Expo's `hostUri`, else the host the JS bundle was loaded from,
 *    e.g. `192.168.1.45:8092`): that address. The
 *    phone already reaches the computer there, and the emulators listen on all interfaces
 *    (`"host": "0.0.0.0"` in citypass-backend/firebase.json).
 * 4. Native, Metro on loopback (USB: `expo run:android` loads `localhost:<port>` through adb reverse):
 *    127.0.0.1. Works on a real phone and the Android emulator once the emulator ports are forwarded
 *    too: `npm run android:emulators` (`npm run android` does it first).
 * 5. Otherwise (no dev server, or a `--tunnel` host): 10.0.2.2 on Android (the emulator's alias for
 *    the computer), 127.0.0.1 on iOS.
 */
export function resolveEmulatorHost(input: {
  override?: string;
  platform: string;
  devServerHostUri?: string;
  bundleUrl?: string;
}): string {
  const override = input.override?.trim();
  if (override) return override;
  if (input.platform === 'web') return '127.0.0.1';
  const devHost = hostOf(input.devServerHostUri ?? hostUriOfBundle(input.bundleUrl));
  if (devHost && LOOPBACK.has(devHost)) return '127.0.0.1';
  if (devHost && !devHost.endsWith('.exp.direct')) return devHost;
  return input.platform === 'android' ? '10.0.2.2' : '127.0.0.1';
}

export function emulatorHost(): string {
  return resolveEmulatorHost({
    override: process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST,
    platform: Platform.OS,
    devServerHostUri: Constants.expoConfig?.hostUri,
    bundleUrl: Platform.OS === 'web' ? undefined : readBundleUrl(),
  });
}
