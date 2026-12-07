/**
 * Web Firebase Auth with `browserLocalPersistence` (survives reloads, shared across tabs).
 * SSR-safe: nothing runs at import time, and on the server (no `window`) it falls back to
 * in-memory persistence. The app only calls this from effects and event handlers.
 */
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';

import { getFirebaseApp } from './app';
import { emulatorHost, emulatorsEnabled, EMULATOR_PORTS } from './config';

let instance: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (instance) return instance;
  const app = getFirebaseApp();
  const persistence = typeof window === 'undefined' ? inMemoryPersistence : browserLocalPersistence;
  let auth: Auth;
  try {
    auth = initializeAuth(app, { persistence });
  } catch {
    // Already initialized for this app (e.g. after Fast Refresh): reuse it.
    auth = getAuth(app);
  }
  // Skip when already connected (Fast Refresh reuses the Auth instance; reconnecting throws).
  if (emulatorsEnabled() && !auth.emulatorConfig) {
    connectAuthEmulator(auth, `http://${emulatorHost()}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
  }
  instance = auth;
  return auth;
}
