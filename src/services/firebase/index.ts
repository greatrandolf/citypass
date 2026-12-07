/** Firebase plumbing for `src/services/*.firebase.ts`. Nothing here runs at import time. */
export { getFirebaseApp } from './app';
export { getFirebaseAuth } from './auth';
export { callFunction, type CallFn } from './callables';
export { emulatorsEnabled, FUNCTIONS_REGION, readFirebaseConfig } from './config';
export type * from './dto';
export { detailsReason, firebaseCode, functionsCode, isPermissionDenied, toAuthError, toScanError } from './errors';
export { getAppFirestore } from './firestore';
export { firestoreSweeperBackend, type SweeperBackend } from './sweeper-backend';
export { getCallableFunctions, getPhotoStorage } from './sdk';
export { photoDownloadUrl } from './storage';
export { prepareReportJpeg, type PreparedReportJpeg } from './report-jpeg';
