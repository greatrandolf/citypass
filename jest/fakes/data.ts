/**
 * TEST-ONLY synthetic data for the Jest fakes. Names and values are invented; nothing here is
 * real vendor or staff data, and nothing outside `jest/` and `__tests__/` may import it.
 */
import type { StaffUser } from '@/services/auth';
import type { PassStatus, ScanVendor } from '@/services/scans';

/** Generated per run so no password literal lives in the repo. */
export const TEST_PASSWORD = `fake-${Math.random().toString(36).slice(2, 12)}`;

export const TEST_INSPECTOR: StaffUser = {
  id: 'inspector-test-1',
  name: 'Test Inspector',
  email: 'inspector@example.test',
  roles: ['inspector'],
};

/** Credit Investigation Location only (ci-location-role): CI Location and Account tabs. */
export const TEST_CI: StaffUser = {
  id: 'ci-test-1',
  name: 'Test Ci',
  email: 'ci@example.test',
  roles: ['ciLocation'],
};

/** Inspector and Credit Investigation Location: every Vendor Management tab. */
export const TEST_INSPECTOR_CI: StaffUser = {
  id: 'inspector-ci-test-1',
  name: 'Test Inspector Ci',
  email: 'inspector-ci@example.test',
  roles: ['inspector', 'ciLocation'],
};

/** Officer only: a portal role, refused by the app (ci-location-role D4). */
export const TEST_OFFICER: StaffUser = {
  id: 'officer-test-1',
  name: 'Test Officer',
  email: 'officer@example.test',
  roles: ['officer'],
};

/** A vendor in the fake registry plus how its card QR verifies. */
export type FakeVendor = ScanVendor & { qrStatus: PassStatus; lookupStatus: PassStatus };

export const FAKE_VENDORS: readonly FakeVendor[] = [
  {
    id: 'CEB-VND-2026-0001',
    fullName: 'Alpha Testvendor',
    associationName: 'TEST VENDORS ASSOCIATION',
    businessType: 'Dry goods',
    expiryDate: '2099-12-31',
    photoPath: 'vendor-photos/CEB-VND-2026-0001/photo.jpg',
    qrStatus: 'valid',
    lookupStatus: 'valid',
  },
  {
    id: 'CEB-VND-2025-0002',
    fullName: 'Bravo Samplevendor',
    associationName: 'SAMPLE VENDORS ASSOCIATION',
    businessType: 'Vegetables',
    expiryDate: '2020-01-31',
    photoPath: null,
    qrStatus: 'expired',
    lookupStatus: 'expired',
  },
  {
    id: 'CEB-VND-2026-0003',
    fullName: 'Charlie Testvendor',
    associationName: 'TEST VENDORS ASSOCIATION',
    businessType: 'Fish',
    expiryDate: '2099-12-31',
    photoPath: null,
    qrStatus: 'revoked',
    lookupStatus: 'revoked',
  },
  {
    id: 'CEB-VND-2026-0004',
    fullName: 'Delta Samplevendor',
    associationName: 'SAMPLE VENDORS ASSOCIATION',
    businessType: 'Fruit',
    expiryDate: '2099-12-31',
    photoPath: null,
    qrStatus: 'mismatch',
    lookupStatus: 'valid',
  },
];

/** The fake "signature" the Jest scan service accepts. Real tokens are signed by the backend. */
export const FAKE_QR_SIGNATURE = 'fake-sig';

function b64url(text: string): string {
  return globalThis.btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A CityPass-shaped fake QR token (`CP1.<payload>.<sig>`) printed for a vendor. */
export function fakeQr(vendorId: string, signature: string = FAKE_QR_SIGNATURE): string {
  return `CP1.${b64url(JSON.stringify({ v: 1, id: vendorId, exp: '2099-12-31' }))}.${signature}`;
}

/** A token for an ID that has no vendor (QR not-registered). */
export const UNREGISTERED_QR = fakeQr('CEB-VND-2026-9999');
/** Not CityPass-shaped at all: the scanner skips the printed-ID step; the server says tampered. */
export const TAMPERED_QR = 'garbage-qr-payload';
/** CityPass-shaped but with a bad signature: the printed-ID step shows, then the server says tampered. */
export const BAD_SIGNATURE_QR = fakeQr('CEB-VND-2026-0001', 'bad-sig');

export const TEST_SWEEPER: StaffUser = {
  id: 'sweeper-test-1',
  name: 'Test Sweeper',
  email: 'sweeper@example.test',
  roles: ['streetSweeper'],
};

/** CCTO only: refused by the app (no app role). */
export const TEST_CCTO: StaffUser = { id: 'ccto-test-1', name: 'Test Ccto', email: 'ccto@example.test', roles: ['ccto'] };

/** A 43-char base64url token like the backend's (synthetic). */
export function fakeActivationToken(label: string): string {
  return `fake${label}`.padEnd(43, 'x');
}

/** Activation links the fake backend knows: token → the account it activates. */
export const FAKE_ACTIVATIONS: Readonly<Record<string, StaffUser>> = {
  [fakeActivationToken('Inspector')]: TEST_INSPECTOR,
  [fakeActivationToken('Sweeper')]: TEST_SWEEPER,
  [fakeActivationToken('Ci')]: TEST_CI,
  // No app role: the app channel refuses it (the same link still sets a portal password).
  [fakeActivationToken('Officer')]: TEST_OFFICER,
};

export function activationLink(token: string, origin = 'https://portal.example.test'): string {
  return `${origin}/activate#token=${token}`;
}
