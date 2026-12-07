import { emulatorHost, emulatorsEnabled, parseFirebaseConfig, resolveEmulatorHost } from '@/services/firebase/config';

describe('parseFirebaseConfig', () => {
  const full = {
    apiKey: 'k',
    authDomain: 'example.firebaseapp.com',
    projectId: 'example',
    storageBucket: 'example.appspot.com',
    messagingSenderId: '1',
    appId: '1:1:web:1',
  };

  it('returns the trimmed config', () => {
    expect(parseFirebaseConfig({ ...full, apiKey: ' k ' })).toEqual(full);
  });

  it('names every missing EXPO_PUBLIC_FIREBASE_* variable and points at citypass/.env', () => {
    expect(() => parseFirebaseConfig({ ...full, apiKey: '', appId: undefined })).toThrow(
      /EXPO_PUBLIC_FIREBASE_API_KEY, EXPO_PUBLIC_FIREBASE_APP_ID in citypass\/\.env/,
    );
  });
});

describe('emulator switch', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('is on only for EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1', () => {
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '1';
    expect(emulatorsEnabled()).toBe(true);
    process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS = '0';
    expect(emulatorsEnabled()).toBe(false);
  });

  it('defaults to 127.0.0.1 on iOS (the Jest platform) without a host override', () => {
    expect(emulatorHost()).toBe('127.0.0.1');
  });
});

describe('resolveEmulatorHost', () => {
  it('uses Metro\'s LAN host on a physical Android device', () => {
    expect(resolveEmulatorHost({ platform: 'android', devServerHostUri: '192.168.1.45:8081' })).toBe('192.168.1.45');
  });

  it('uses Metro\'s LAN host on a physical iPhone', () => {
    expect(resolveEmulatorHost({ platform: 'ios', devServerHostUri: '10.0.0.7:8081' })).toBe('10.0.0.7');
  });

  it('prefers EXPO_PUBLIC_FIREBASE_EMULATOR_HOST over everything', () => {
    expect(
      resolveEmulatorHost({ override: ' 172.16.0.2 ', platform: 'android', devServerHostUri: '192.168.1.45:8081' }),
    ).toBe('172.16.0.2');
  });

  it('uses 127.0.0.1 when Metro is reached over USB (loopback through adb reverse)', () => {
    expect(resolveEmulatorHost({ platform: 'android', devServerHostUri: 'localhost:8083' })).toBe('127.0.0.1');
    expect(resolveEmulatorHost({ platform: 'android', devServerHostUri: '127.0.0.1:8081' })).toBe('127.0.0.1');
  });

  it('falls back to 10.0.2.2 on Android with a tunnel host or no dev server', () => {
    expect(resolveEmulatorHost({ platform: 'android', devServerHostUri: 'abc-anonymous-8081.exp.direct' })).toBe(
      '10.0.2.2',
    );
    expect(resolveEmulatorHost({ platform: 'android' })).toBe('10.0.2.2');
  });

  it('uses 127.0.0.1 on web and the iOS simulator without a LAN host', () => {
    expect(resolveEmulatorHost({ platform: 'web', devServerHostUri: '192.168.1.45:8081' })).toBe('127.0.0.1');
    expect(resolveEmulatorHost({ platform: 'ios' })).toBe('127.0.0.1');
  });

  it('uses the bundle URL when the build has no hostUri (no expo-dev-client)', () => {
    expect(
      resolveEmulatorHost({ platform: 'android', bundleUrl: 'http://localhost:8083/index.bundle?platform=android' }),
    ).toBe('127.0.0.1');
    expect(
      resolveEmulatorHost({ platform: 'android', bundleUrl: 'http://192.168.1.45:8083/index.bundle?platform=android' }),
    ).toBe('192.168.1.45');
  });

  it('ignores an embedded bundle (no dev server)', () => {
    expect(resolveEmulatorHost({ platform: 'android', bundleUrl: 'assets://index.android.bundle' })).toBe('10.0.2.2');
  });
});
