import { Colors } from '@/constants/theme';
import type { PassStatus, ScanResult } from '@/services/scans';
import {
  isReportable,
  actionContent,
  CARD_FIELDS,
  checksumRow,
  expiryLabel,
  fieldCheckContent,
  historyTitle,
  isDetailMismatch,
  isPendingCi,
  PENDING_CI_LABEL,
  PENDING_CI_TEXT,
  ownerStatusContent,
  statusContent,
  statusTone,
  unverifiedContent,
} from '@/utils/scan-status';
import { toneColors } from '@/utils/status-colors';

const vendor = {
  id: 'CEB-VND-2025-0192',
  fullName: 'Testa Vendora',
  associationName: 'TEST VENDORS ASSOCIATION',
  businessType: 'Dry goods',
  expiryDate: '2026-10-15',
  photoPath: null,
};
const base = { method: 'qr' as const, vendor, checkedAt: '2026-11-25T03:00:00Z' };

describe('statusContent', () => {
  it.each([
    ['valid', 'success', 'verified', 'Valid & Registered ID', 'Printed ID matches official Cebu City QR record.', 'Active Pass'],
    ['expired', 'warning', 'schedule', 'Accreditation Expired', 'ID matches registry, but validity lapsed 41 days ago.', 'Expired'],
    ['not-registered', 'error', 'gpp-bad', 'Unregistered / Not Found', 'No Cebu City Hall record matches this QR code.', 'Not Found'],
    ['tampered', 'error', 'gpp-bad', 'Fake ID', 'This QR code was not issued by Cebu CityPass or has been altered.', 'Fake ID'],
    ['id-mismatch', 'error', 'badge', 'Fake ID Card', 'The printed Vendor ID does not match this QR code.', 'Fake ID Card'],
    [
      'mismatch',
      'error',
      'sync-problem',
      'QR Does Not Match Record',
      'This vendor is registered, but the QR is outdated or altered. A newer ID may have been issued.',
      'Mismatch',
    ],
    ['revoked', 'error', 'block', 'Pass Revoked', "This vendor's pass has been revoked by the City Market office.", 'Revoked'],
  ] as const)('%s', (status, tone, icon, title, text, label) => {
    expect(statusContent({ ...base, status })).toEqual({ tone, icon, title, text, label, labelTone: tone });
    expect(statusTone(status)).toBe(tone);
  });

  it('manual lookups use the Vendor ID wording', () => {
    expect(statusContent({ ...base, method: 'manual', status: 'valid' }).text).toBe('Vendor ID matches an active Cebu City record.');
    expect(statusContent({ ...base, method: 'manual', status: 'not-registered', vendor: null }).text).toBe(
      'No Cebu City Hall record matches this Vendor ID.',
    );
  });

  it('1 day is singular', () => {
    expect(statusContent({ ...base, status: 'expired', vendor: { ...vendor, expiryDate: '2026-11-24' } }).text).toBe(
      'ID matches registry, but validity lapsed 1 day ago.',
    );
  });
});

describe('actions and rows', () => {
  it.each([
    ['valid', 'inspected', 'Log Verified Inspection', 'task-alt', 'primary', 'Inspection logged'],
    ['expired', 'renewal-flagged', 'Flag for Renewal', 'notification-important', 'warning', 'Flagged for renewal'],
    ['not-registered', 'reported', 'Report Unregistered ID', 'report', 'danger', 'Reported'],
    ['tampered', 'reported', 'Report Invalid ID', 'report', 'danger', 'Reported'],
    ['mismatch', 'reported', 'Report Invalid ID', 'report', 'danger', 'Reported'],
    ['revoked', 'reported', 'Report Invalid ID', 'report', 'danger', 'Reported'],
    ['id-mismatch', 'reported', 'Report Fake ID', 'report', 'danger', 'Reported'],
  ] as const)('%s → %s', (status, action, label, icon, variant, doneLabel) => {
    expect(actionContent(status)).toEqual({ action, label, icon, variant, doneLabel });
  });

  it('checksum row', () => {
    expect(checksumRow('valid', 'qr')).toEqual({ label: 'QR Checksum', value: 'MATCHED' });
    expect(checksumRow('expired', 'qr')).toEqual({ label: 'QR Checksum', value: 'MATCHED' });
    expect(checksumRow('mismatch', 'qr')).toEqual({ label: 'QR Checksum', value: 'MISMATCH' });
    expect(checksumRow('valid', 'manual')).toEqual({ label: 'Checked by', value: 'Manual ID entry' });
  });

  it('expiry label', () => {
    const statuses: PassStatus[] = ['valid', 'revoked', 'mismatch'];
    for (const s of statuses) expect(expiryLabel(s)).toBe('Valid Until');
    expect(expiryLabel('expired')).toBe('Expired On');
  });

  it('history title falls back to the ID, then "Fake QR Code"', () => {
    const r = (patch: Partial<ScanResult>) => ({ vendor: null, checkedId: null, ...patch });
    expect(historyTitle(r({ vendor }))).toBe('Testa Vendora');
    expect(historyTitle(r({ checkedId: 'CEB-VND-2026-9999' }))).toBe('CEB-VND-2026-9999');
    expect(historyTitle(r({}))).toBe('Fake QR Code');
  });

  it('tone colours come from the theme tokens', () => {
    expect(toneColors('success', Colors.dark)).toEqual({
      container: Colors.dark.successContainer,
      onContainer: Colors.dark.onSuccessContainer,
      accent: Colors.dark.success,
    });
    expect(toneColors('warning', Colors.light).accent).toBe(Colors.light.warning);
    expect(toneColors('error', Colors.light).container).toBe(Colors.light.errorContainer);
  });
});

describe('printed-id-match content', () => {
  it('owner status badge: Valid / Expired / Revoked', () => {
    expect(ownerStatusContent('valid')).toEqual({ label: 'Valid', variant: 'success' });
    expect(ownerStatusContent('expired')).toEqual({ label: 'Expired', variant: 'warning' });
    expect(ownerStatusContent('revoked')).toEqual({ label: 'Revoked', variant: 'error' });
  });

  it('unverified card: "Fake Details" for a tampered QR; manual lookups keep "Unverified Vendor ID"', () => {
    expect(unverifiedContent('tampered', 'qr')).toEqual({
      title: 'Fake Details',
      note: 'This QR code is not a valid CityPass code.',
    });
    expect(unverifiedContent('not-registered', 'qr').title).toBe('Unverified QR Payload');
    expect(unverifiedContent('not-registered', 'manual').title).toBe('Unverified Vendor ID');
  });

  it('id-mismatch is a red status', () => {
    expect(statusTone('id-mismatch')).toBe('error');
  });
});

describe('printed card checks (Amendment A)', () => {
  const base = { status: 'id-mismatch' as const, method: 'qr' as const, vendor: null, checkedAt: '2026-11-25T03:00:00.000Z' };

  it('fieldCheckContent: symbol plus words for each status', () => {
    expect(fieldCheckContent('match')).toEqual({ symbol: '✓', text: 'Matches', tone: 'success' });
    expect(fieldCheckContent('mismatch')).toEqual({ symbol: '✗', text: 'Does not match', tone: 'error' });
    expect(fieldCheckContent('unread')).toEqual({ symbol: '–', text: 'Not read', tone: 'neutral' });
  });

  it('CARD_FIELDS lists the five card fields in card order', () => {
    expect(CARD_FIELDS.map((f) => f.label)).toEqual(['Vendor ID', 'Name', 'Association', 'Business type', 'Valid until']);
  });

  it('id-mismatch text: printed details vs printed Vendor ID', () => {
    const detail = [
      { field: 'vendorId', status: 'match' },
      { field: 'fullName', status: 'mismatch' },
    ] as const;
    const id = [
      { field: 'vendorId', status: 'mismatch' },
      { field: 'fullName', status: 'match' },
    ] as const;
    expect(isDetailMismatch([...detail])).toBe(true);
    expect(isDetailMismatch([...id])).toBe(false);
    expect(isDetailMismatch(undefined)).toBe(false);
    expect(statusContent({ ...base, fieldChecks: [...detail] }).text).toBe('The details printed on the card do not match this QR code.');
    expect(statusContent({ ...base, fieldChecks: [...id] }).text).toBe('The printed Vendor ID does not match this QR code.');
    expect(statusContent(base).text).toBe('The printed Vendor ID does not match this QR code.');
  });
});

describe('isReportable (scan-report-photo AC5)', () => {
  // Must equal the backend's ACTION_STATUSES.reported (citypass-backend/functions/src/scans/record-scan-action.ts,
  // pinned by test/unit/scanner.test.ts "the reported statuses are exactly the app's reportable list").
  const BACKEND_REPORTED: PassStatus[] = ['not-registered', 'tampered', 'mismatch', 'revoked', 'id-mismatch'];
  const ALL: PassStatus[] = ['valid', 'expired', 'not-registered', 'tampered', 'mismatch', 'revoked', 'id-mismatch'];

  it('is true for exactly the backend reported statuses', () => {
    expect(ALL.filter(isReportable)).toEqual(BACKEND_REPORTED);
  });

  it('is false for valid and expired', () => {
    expect(isReportable('valid')).toBe(false);
    expect(isReportable('expired')).toBe(false);
  });
});

describe('Pending CI (ci-pending-status AC8, AC9)', () => {
  const ALL: PassStatus[] = ['valid', 'expired', 'not-registered', 'tampered', 'id-mismatch', 'mismatch', 'revoked'];

  it('a valid pass with an unverified location is labelled Pending CI in warning; the rest is unchanged', () => {
    const plain = statusContent({ ...base, status: 'valid' });
    expect(statusContent({ ...base, status: 'valid', locationVerified: false })).toEqual({
      ...plain,
      label: 'Pending CI',
      labelTone: 'warning',
    });
    expect(plain).toMatchObject({ tone: 'success', title: 'Valid & Registered ID', label: 'Active Pass', labelTone: 'success' });
    expect(PENDING_CI_LABEL).toBe('Pending CI');
    expect(PENDING_CI_TEXT).toBe(
      "Location pending credit investigation. An inspector must verify this vendor's location on site with CI Location.",
    );
  });

  it('a verified or unknown (older backend) valid pass stays Active Pass in success', () => {
    for (const locationVerified of [true, undefined]) {
      expect(statusContent({ ...base, status: 'valid', locationVerified })).toMatchObject({
        tone: 'success',
        label: 'Active Pass',
        labelTone: 'success',
      });
    }
  });

  it('every other status ignores the flag, with labelTone === tone', () => {
    for (const status of ALL.filter((s) => s !== 'valid')) {
      const without = statusContent({ ...base, status });
      const pending = statusContent({ ...base, status, locationVerified: false });
      expect(pending).toEqual(without);
      expect(pending.labelTone).toBe(pending.tone);
    }
  });

  it('isPendingCi only for a valid pass with locationVerified === false', () => {
    for (const status of ALL) {
      expect(isPendingCi({ status, locationVerified: false })).toBe(status === 'valid');
      expect(isPendingCi({ status, locationVerified: true })).toBe(false);
      expect(isPendingCi({ status })).toBe(false);
    }
  });
});
