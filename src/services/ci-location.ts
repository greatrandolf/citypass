/**
 * CI Location service contract (ci-location-verification): looks up the vendor of a scanned QR with
 * its pin, and saves an on-site verified pin with the GPS fix and a storefront photo. The
 * implementation is `ci-location.firebase.ts`; Jest swaps in an in-memory fake from `jest/fakes/`.
 */
import type { ScanVendor } from '@/services/scans';

/** A WGS84 point in degrees. */
export type CiPoint = { lat: number; lng: number };

/** Where the vendor's pin came from (null: no pin yet). */
export type CiLocationSource = 'on-site' | 'portal' | null;

export type CiVerification = { byName: string; /** ISO timestamp. */ at: string; accuracyM: number };

/** The vendor of a scanned QR, its pin and where the pin came from (never addresses or contacts). */
export type CiLocation = {
  vendor: ScanVendor;
  passStatus: 'valid' | 'expired';
  location: CiPoint | null;
  source: CiLocationSource;
  verification: CiVerification | null;
};

export type CiSaveResult = CiLocation & { previousLocation: CiPoint | null; movedM: number | null };

export type CiSaveInput = {
  /** The scanned QR token. */
  token: string;
  lat: number;
  lng: number;
  accuracyM: number;
  /** Local file URI of the storefront photo; the service shrinks it to a JPEG (the caller deletes it). */
  photoUri: string;
  /** The pin that was shown ("lat,lng", 6 decimals), or null when there was none. */
  expectedLocation: string | null;
};

export type CiLocationErrorCode =
  | 'network'
  /** The server answered with an error of its own (internal, its photo write, quota): retry. */
  | 'server'
  | 'not-authorized'
  | 'qr-invalid'
  | 'vendor-not-found'
  | 'vendor-deactivated'
  | 'qr-superseded'
  | 'accuracy-too-low'
  | 'location-invalid'
  | 'photo-rejected'
  | 'location-changed';

export const CI_LOCATION_ERROR_MESSAGES: Record<CiLocationErrorCode, string> = {
  network: 'No connection. CI Location needs the internet — connect and try again.',
  server: 'Could not save the location. Try again.',
  'not-authorized': 'This account is not authorized for the CityPass scanner.',
  'qr-invalid': 'This QR code is not a valid CityPass ID.',
  'vendor-not-found': 'This QR is not registered to a vendor.',
  'vendor-deactivated': "This vendor is deactivated. The location can't be changed.",
  'qr-superseded': "This ID card was replaced. Scan the vendor's current card.",
  'accuracy-too-low': 'Waiting for a better GPS fix',
  'location-invalid': 'This location could not be used. Wait for a new GPS fix and try again.',
  'photo-rejected': 'The photo could not be used. Retake it.',
  'location-changed': 'The location was changed by someone else. Check it and try again.',
};

export class CiLocationError extends Error {
  readonly code: CiLocationErrorCode;

  constructor(code: CiLocationErrorCode, message: string = CI_LOCATION_ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'CiLocationError';
    this.code = code;
  }
}

export type CiLocationService = {
  /** `getVendorLocation`: rejects with `CiLocationError`. Writes nothing. */
  lookup(token: string): Promise<CiLocation>;
  /** `setVerifiedLocation`: rejects with `CiLocationError`. Nothing is queued. */
  save(input: CiSaveInput): Promise<CiSaveResult>;
};
