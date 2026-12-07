/**
 * The single Firebase app instance. Created lazily on first use (never at import time), so server
 * rendering and Jest never initialize Firebase.
 */
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

import { readFirebaseConfig } from './config';

export function getFirebaseApp(): FirebaseApp {
  // Fast Refresh re-evaluates modules; reuse the existing default app instead of re-initializing.
  return getApps().length > 0 ? getApp() : initializeApp(readFirebaseConfig());
}
