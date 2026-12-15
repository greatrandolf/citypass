/**
 * Service entry point. Screens and hooks import auth, scan and camera helpers from `@/services`
 * only. The instances live in `instances.ts` (Firebase).
 */
export { activationService, authService, ciLocationService, deviceCredentialStore, scanService, sweeperService } from '@/services/instances';

export { toPinAuthError, type ActivationPreview, type ActivationService } from '@/services/activation';
export * from '@/services/auth';
export type { DeviceCredential, DeviceCredentialStore } from '@/services/device-credential.types';
export * from '@/services/scans';
// CI Location (ci-location-verification): on-site verification of a vendor's pin.
export * from '@/services/ci-location';
// `.web.ts` on web (browser camera detection); native always has a camera.
export { CAN_OPEN_SETTINGS, isCameraAvailable, openAppSettings } from '@/services/camera';
// `.web.ts` on web (always unsupported); native uses expo-text-extractor and deletes the photo after OCR.
export { deletePhoto, isTextRecognitionSupported, readCardPhoto } from '@/services/text-recognition';
// The kept report photo (scan-report-photo D3): one store per app; `sweepReportPhotos` at app start.
export { reportPhotos, sweepReportPhotos } from '@/services/report-photos';
// Street Sweepers (sweeper-mobile-check-in): data, check-in callable, location and the outbox files.
export * from '@/services/sweepers';
// `.web.ts` on web (unsupported: check-ins are Android-only).
export {
  CI_LOCATION_RATIONALE,
  explainCiLocationOnce,
  locationService,
  type LocationPermission,
  type LocationService,
  type LocationWatch,
} from '@/services/location';
// `.web.ts` on web (no files). Jest: `jest/fakes/check-in-outbox-files.ts`.
export { checkInOutboxFiles } from '@/services/check-in-outbox-files';
// Inspection reports (inspector-reports-log D10): `.web.ts` in memory. Jest: `jest/fakes/report-outbox-files.ts`.
export { reportOutboxFiles } from '@/services/report-outbox-files';
export { newRequestId } from '@/services/request-id';
