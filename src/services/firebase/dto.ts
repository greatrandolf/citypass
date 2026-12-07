/**
 * Wire shapes of the scanner callables (mirrors `citypass-backend/functions/src/lib/types.ts`).
 * Keep in sync with the backend; the app maps these to its own `ScanResult` type.
 */
import type { AccountRole } from '@/services/auth';
import type { FieldCheck, OwnerStatus, PassStatus, PrintedCard, ScanAction } from '@/services/scans';
import type { Rating } from '@/services/sweepers';

/** Scanner-safe vendor summary: never birth date, addresses, contact number or emergency contact. */
export type PassVendorSummaryDto = {
  id: string;
  fullName: string;
  associationName: string;
  businessType: string;
  /** `YYYY-MM-DD`. */
  expiryDate: string;
  /** Storage path under `vendor-photos/{id}/`, resolved with `getDownloadURL`. */
  photoPath: string | null;
};

export type VerifyPassDto = {
  status: PassStatus;
  vendor?: PassVendorSummaryDto;
  /** ISO timestamp. */
  checkedAt: string;
  /** The `scans/{id}` audit doc the check wrote. */
  scanId: string;
  /** Echo of the normalized printed Vendor ID, when the request had one. */
  printedId?: string;
  /** Only for `id-mismatch`: the QR owner's pass status. */
  ownerStatus?: OwnerStatus;
  /** Only when the request had `printed` and the QR owner's record was compared. */
  fieldChecks?: FieldCheck[];
};

export type ScanActionDto = {
  scanId: string;
  action: ScanAction;
  actionAt: string;
  /** True when the report photo was stored and linked (scan-report-photo). */
  reportPhoto?: boolean;
};

/** The ID-card photo sent with a `reported` action (base64 JPEG, at most 2 MB decoded). */
export type ReportPhotoDto = { contentType: 'image/jpeg'; data: string };

/** `checkActivation`: who the activation token belongs to (no sign-in needed). */
export type CheckActivationDto = { name: string; email: string; emailMasked: string; roles: AccountRole[]; expiresAt: string };

/** `redeemActivationMobile`: returned once; the app keeps the device ID and secret in SecureStore. */
export type RedeemMobileDto = {
  uid: string;
  deviceId: string;
  deviceSecret: string;
  customToken: string;
  name: string;
  email: string;
  roles: AccountRole[];
};

/** `submitRouteCheckIn` request (street-sweepers-v2 mobile contract plus `rating`, sweeper-mobile-check-in). */
export type SubmitRouteCheckInReq = {
  clientRequestId: string;
  routeId: string;
  location: { lat: number; lng: number; accuracyM: number };
  photo: { contentType: 'image/jpeg'; data: string };
  capturedAt?: string;
  rating?: Rating;
};

/** `submitRouteCheckIn` response. `rating` is the stored value (absent from servers older than this feature). */
export type CheckInDto = {
  checkInId: string;
  routeId: string;
  assignmentId: string;
  cleanerId: string;
  occurrence: { date: string; start: string; end: string };
  receivedAt: string;
  duplicate: boolean;
  rating?: number | null;
};

/** Callable name → request and response types. */
export type CallableContract = {
  verifyPass: { req: { token: string; printedId?: string; printed?: PrintedCard }; res: VerifyPassDto };
  recordScanAction: { req: { scanId: string; action: ScanAction; reportPhoto?: ReportPhotoDto }; res: ScanActionDto };
  checkActivation: { req: { token: string }; res: CheckActivationDto };
  redeemActivationMobile: { req: { token: string; pin: string; deviceLabel?: string }; res: RedeemMobileDto };
  signInWithPin: { req: { deviceId: string; deviceSecret: string; pin: string }; res: { customToken: string } };
  submitRouteCheckIn: { req: SubmitRouteCheckInReq; res: CheckInDto };
};

export type CallableName = keyof CallableContract;
