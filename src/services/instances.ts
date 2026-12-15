/**
 * The app's service instances: Firebase Authentication (email/password and PIN), the activation
 * check, the Firebase scan service, the Street Sweepers service, the CI Location service, and this phone's device credential store. Firebase itself
 * initializes lazily on first use, never at import time (SSR-safe). Jest replaces this module with
 * in-memory fakes (`jest/fakes/`, wired in `jest.setup.tsx`).
 */
import * as Device from 'expo-device';

import { createActivationApi, createActivationService, type ActivationService } from '@/services/activation';
import type { AuthService } from '@/services/auth';
import type { CiLocationService } from '@/services/ci-location';
import { createFirebaseCiLocationService } from '@/services/ci-location.firebase';
import { createFirebaseAuthService } from '@/services/auth.firebase';
// `.web.ts` on web: no secure storage, so PIN sign-in is unsupported there.
import { secureDeviceCredentialStore } from '@/services/device-credential';
import type { DeviceCredentialStore } from '@/services/device-credential.types';
import { callFunction, firestoreSweeperBackend, getFirebaseAuth, photoDownloadUrl, prepareReportJpeg } from '@/services/firebase';
import type { ScanService } from '@/services/scans';
import { createFirebaseScanService } from '@/services/scans.firebase';
import type { SweeperService } from '@/services/sweepers';
import { createFirebaseSweeperService } from '@/services/sweepers.firebase';

const activationApi = createActivationApi(callFunction);

export const deviceCredentialStore: DeviceCredentialStore = secureDeviceCredentialStore;

export const authService: AuthService = createFirebaseAuthService({
  getAuth: getFirebaseAuth,
  activation: activationApi,
  credentials: deviceCredentialStore,
  deviceLabel: () => Device.modelName?.trim().slice(0, 80) || 'Phone',
});

export const activationService: ActivationService = createActivationService(activationApi);

export const scanService: ScanService = createFirebaseScanService({
  call: callFunction,
  downloadUrl: photoDownloadUrl,
  // `.web.ts` on web (always rejects: there is never a captured photo there).
  prepareReportJpeg,
});

export const sweeperService: SweeperService = createFirebaseSweeperService({
  backend: firestoreSweeperBackend,
  call: callFunction,
  // `.web.ts` on web (always rejects): check-ins are Android-only.
  prepareJpeg: prepareReportJpeg,
});

export const ciLocationService: CiLocationService = createFirebaseCiLocationService({
  call: callFunction,
  // `.web.ts` on web (always rejects): CI Location is Android-only.
  prepareReportJpeg,
});
