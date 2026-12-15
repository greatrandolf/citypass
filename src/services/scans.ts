/**
 * Scan service contract: checks a scanned QR (with the printed card, when given) against the
 * registry, records the follow-up action, and resolves vendor photos. The implementation is `scans.firebase.ts`; Jest
 * swaps in an in-memory fake from `jest/fakes/`.
 */

export type PassStatus =
  | 'valid'
  | 'expired'
  | 'tampered'
  | 'not-registered'
  | 'revoked'
  | 'mismatch'
  /** A genuine QR whose registered vendor ID differs from the Vendor ID printed on the card. */
  | 'id-mismatch';

/** Pass status of a QR's owner, reported with `id-mismatch` (shown on the Vendor profile). */
export type OwnerStatus = 'valid' | 'expired' | 'revoked';

/**
 * How the vendor was identified: a scanned QR, or (`manual`, legacy) a standalone typed Vendor ID.
 * The app only creates `qr` checks now; `manual` is kept so older/server-written scans still display.
 */
export type ScanMethod = 'qr' | 'manual';

export type ScanAction = 'inspected' | 'renewal-flagged' | 'reported';

/** What the scanner may see about a vendor (no personal details beyond the card). */
export type ScanVendor = {
  id: string;
  fullName: string;
  associationName: string;
  businessType: string;
  /** `YYYY-MM-DD`. */
  expiryDate: string;
  photoPath: string | null;
};

/** Details read from the front of the printed card (on-device OCR). Only `vendorId` is required. */
export type PrintedCard = {
  vendorId: string;
  fullName?: string;
  associationName?: string;
  businessType?: string;
  /** `YYYY-MM-DD`. */
  expiryDate?: string;
};

export type CardField = 'vendorId' | 'fullName' | 'associationName' | 'businessType' | 'expiryDate';

export type FieldCheckStatus = 'match' | 'mismatch' | 'unread';

/** The server's comparison of one printed-card field with the QR owner's record. */
export type FieldCheck = { field: CardField; status: FieldCheckStatus };

export type RecordedAction = {
  action: ScanAction;
  /** ISO timestamp. */
  actionAt: string;
  /** True when the captured ID-card photo was stored with the report (scan-report-photo). */
  withPhoto?: boolean;
};

/**
 * Where a report was made (inspector-reports-log D9): rounded to 5 decimals (about 1 m); the
 * accuracy in metres when the fix had one. Never written into the photo or into logs.
 */
export type ReportLocation = { lat: number; lng: number; accuracyM?: number };

/** At most this many characters of the optional report note (after trimming; D8). */
export const REPORT_NOTE_MAX = 500;

/** Options of `recordAction`. Only a `reported` action may carry any of them. */
export type RecordActionOptions = {
  /**
   * Local file URI of the captured ID-card photo to send with a `reported` action. The service
   * shrinks it to a JPEG and sends it in the same call; the caller keeps owning (and deletes) `photoUri`.
   */
  photoUri?: string;
  /**
   * The report JPEG already prepared (`prepareReportPhoto`), as base64: sent as is. Used by the
   * report outbox (D10), which keeps the prepared photo while a report is not sent yet.
   */
  photoBase64?: string;
  /** The trimmed note for the investigation (sent as `reportNote`; a blank note is never sent). */
  note?: string;
  /** Where the report was made (sent as `reportLocation`). */
  location?: ReportLocation;
};

export type ScanResult = {
  /** The server's `scans/{id}` audit doc. */
  scanId: string;
  status: PassStatus;
  method: ScanMethod;
  vendor: ScanVendor | null;
  /**
   * The ID that was checked: the typed ID, the vendor's ID (for `id-mismatch`, the QR owner's), or
   * (QR without a vendor) the printed ID, else the ID read from the unverified token payload. Null
   * when the QR is unreadable.
   */
  checkedId: string | null;
  /** ISO timestamp (server). */
  checkedAt: string;
  /** The Vendor ID typed or read from the printed card for a QR check (normalized), or null. */
  printedId: string | null;
  /** Only for `id-mismatch`: the pass status of the QR's owner (`vendor`). */
  ownerStatus?: OwnerStatus;
  /** Per-field comparison, when card details were read and the QR owner's record was compared. */
  fieldChecks?: FieldCheck[];
  /** The values read from the card for this check (kept in memory on this device only). */
  cardRead?: PrintedCard;
  /** Set once the follow-up has been recorded. */
  recorded?: RecordedAction;
  /**
   * Only when the vendor was checked more than 300 m from their pinned business location: the
   * server logged the check as an Inspection Report (off-site-vending-report).
   */
  offSite?: { distanceM: number; limitM: number };
  /** False when the check carried no location, so the designated area could not be checked. */
  locationChecked?: boolean;
  /** Why there was no location: not allowed / turned off, or no position in time. */
  locationIssue?: 'off' | 'no-fix';
  /**
   * ci-pending-status: false = the vendor's location is not verified on site yet (Pending CI);
   * true = verified; absent = unknown (an older backend), shown as before. A scan-time snapshot.
   */
  locationVerified?: boolean;
};

export type ScanErrorCode =
  | 'network'
  | 'not-authorized'
  | 'invalid-id'
  | 'already-recorded'
  | 'not-owner'
  | 'not-found'
  /** The report with its photo did not reach the server (connection or server error): retry. */
  | 'upload'
  /** The photo could not be prepared or the server refused it: report without the photo instead. */
  | 'photo-rejected';

export const SCAN_ERROR_MESSAGES: Record<ScanErrorCode, string> = {
  network: 'Could not reach the registry. Check your connection and try again.',
  'not-authorized': 'This account is not authorized for the CityPass scanner.',
  'invalid-id': 'Enter an ID like CEB-VND-2026-0418.',
  'already-recorded': 'Already recorded.',
  'not-owner': 'Only the person who made this scan can record its follow-up.',
  'not-found': 'This scan is no longer on record.',
  upload: 'The photo did not upload. Check your connection and try again.',
  'photo-rejected': 'The photo could not be attached to this scan.',
};

export class ScanError extends Error {
  readonly code: ScanErrorCode;

  constructor(code: ScanErrorCode, message: string = SCAN_ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'ScanError';
    this.code = code;
  }
}

export interface ScanService {
  /**
   * Checks a scanned QR token (`verifyPass`), compared with the printed card when given: a typed
   * Vendor ID (string, normalized) or the details read from the card (`PrintedCard`). Rejects with
   * `ScanError`.
   */
  verifyQr(token: string, printed?: string | PrintedCard, scanLocation?: ReportLocation | null): Promise<ScanResult>;
  /**
   * Records the follow-up on the caller's own scan, once (`recordScanAction`). With
   * `options.photoUri` (only for `reported`), the photo is resized, re-encoded as JPEG and sent in
   * the same call; the server stores it and links it (`withPhoto`). Rejects with `ScanError`
   * (`upload` / `photo-rejected` for photo failures).
   */
  recordAction(scanId: string, action: ScanAction, options?: RecordActionOptions): Promise<RecordedAction>;
  /**
   * Shrinks the photo at a local URI to the report JPEG and returns it as base64 (for the report
   * outbox). Rejects with `ScanError('photo-rejected')` when it cannot be prepared.
   */
  prepareReportPhoto(uri: string): Promise<string>;
  /** Download URL for a vendor photo Storage path. */
  photoUrl(path: string): Promise<string>;
}
