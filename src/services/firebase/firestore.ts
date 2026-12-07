/**
 * Lazy Firestore instance for the Street Sweepers reads (plan M4). Created on first use, never at
 * import time. `initializeFirestore(app, {})` keeps the Firebase JS SDK v13 defaults: the memory
 * cache (nothing is persisted to disk) and long-polling auto-detection (React Native).
 */
import { connectFirestoreEmulator, getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';

import { getFirebaseApp } from './app';
import { emulatorHost, emulatorsEnabled, EMULATOR_PORTS } from './config';

let instance: Firestore | null = null;

export function getAppFirestore(): Firestore {
  if (instance) return instance;
  const app = getFirebaseApp();
  let db: Firestore;
  let fresh = true;
  try {
    db = initializeFirestore(app, {});
  } catch {
    // Already initialized for this app (e.g. after Fast Refresh): reuse it (already connected).
    db = getFirestore(app);
    fresh = false;
  }
  if (fresh && emulatorsEnabled()) connectFirestoreEmulator(db, emulatorHost(), EMULATOR_PORTS.firestore);
  instance = db;
  return db;
}
