/**
 * Regression (verifier-apk-firebase-key, 2026-12-10): APK 1.3.0 (profile `preview`) closed on launch
 * with "Firebase is not configured" because `.easignore` keeps `.env` out of EAS uploads and the
 * profile did not set EXPO_PUBLIC_FIREBASE_API_KEY. Every build profile must carry the full config.
 */
import { parseFirebaseConfig } from '@/services/firebase/config';

const eas = require('../../../../eas.json') as { build: Record<string, { env?: Record<string, string> }> };

const PROJECT: Record<string, string> = {
  preview: 'citypass-29c3b',
  production: 'citypass-29c3b',
  staging: 'citypass-staging',
};

describe('EAS build profiles', () => {
  it('covers every profile', () => {
    expect(Object.keys(eas.build).sort()).toEqual(Object.keys(PROJECT).sort());
  });

  it.each(Object.keys(PROJECT))('%s carries a complete Firebase config for its project, emulators off', (profile) => {
    const env = eas.build[profile].env ?? {};
    const config = parseFirebaseConfig({
      apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
      authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
    });
    expect(config.projectId).toBe(PROJECT[profile]);
    expect(config.authDomain).toBe(`${PROJECT[profile]}.firebaseapp.com`);
    expect(config.apiKey).toMatch(/^AIza[\w-]{35}$/);
    expect(env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS).toBe('0');
  });
});
