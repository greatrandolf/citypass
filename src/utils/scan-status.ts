/**
 * What the result screen and history show for each scan status. Pure, so every text is unit tested.
 * Colour is never the only signal: each status has its own icon and title.
 */
import type { IconName } from '@packages/ui/Icon';

import type {
  CardField,
  FieldCheck,
  FieldCheckStatus,
  OwnerStatus,
  PassStatus,
  ScanAction,
  ScanMethod,
  ScanResult,
} from '@/services/scans';

import { daysSinceExpiry } from './dates';

export type StatusTone = 'success' | 'warning' | 'error';

export type StatusContent = {
  tone: StatusTone;
  icon: IconName;
  title: string;
  text: string;
  /** Short label for lists and the vendor card pill. */
  label: string;
};

export type ActionContent = {
  action: ScanAction;
  label: string;
  icon: IconName;
  variant: 'primary' | 'warning' | 'danger';
  /** Button text once recorded. */
  doneLabel: string;
};

export function statusTone(status: PassStatus): StatusTone {
  if (status === 'valid') return 'success';
  if (status === 'expired') return 'warning';
  return 'error';
}

function lapsedText(days: number | null): string {
  if (days === null) return 'ID matches registry, but its validity has lapsed.';
  return `ID matches registry, but validity lapsed ${days} ${days === 1 ? 'day' : 'days'} ago.`;
}

/** True when the card's Vendor ID matched the QR but another printed detail did not. */
export function isDetailMismatch(fieldChecks: readonly FieldCheck[] | undefined): boolean {
  if (!fieldChecks) return false;
  const id = fieldChecks.find((c) => c.field === 'vendorId');
  return id?.status === 'match' && fieldChecks.some((c) => c.status === 'mismatch');
}

export function statusContent(
  result: Pick<ScanResult, 'status' | 'method' | 'vendor' | 'checkedAt'> & Pick<Partial<ScanResult>, 'fieldChecks'>,
): StatusContent {
  const manual = result.method === 'manual';
  switch (result.status) {
    case 'valid':
      return {
        tone: 'success',
        icon: 'verified',
        title: 'Valid & Registered ID',
        text: manual ? 'Vendor ID matches an active Cebu City record.' : 'Printed ID matches official Cebu City QR record.',
        label: 'Active Pass',
      };
    case 'expired': {
      const days = result.vendor ? daysSinceExpiry(result.vendor.expiryDate, new Date(result.checkedAt)) : null;
      return { tone: 'warning', icon: 'schedule', title: 'Accreditation Expired', text: lapsedText(days), label: 'Expired' };
    }
    case 'not-registered':
      return {
        tone: 'error',
        icon: 'gpp-bad',
        title: 'Unregistered / Not Found',
        text: manual ? 'No Cebu City Hall record matches this Vendor ID.' : 'No Cebu City Hall record matches this QR code.',
        label: 'Not Found',
      };
    case 'tampered':
      return {
        tone: 'error',
        icon: 'gpp-bad',
        title: 'Fake ID',
        text: 'This QR code was not issued by Cebu CityPass or has been altered.',
        label: 'Fake ID',
      };
    case 'id-mismatch':
      return {
        tone: 'error',
        icon: 'badge',
        title: 'Fake ID Card',
        text: isDetailMismatch(result.fieldChecks)
          ? 'The details printed on the card do not match this QR code.'
          : 'The printed Vendor ID does not match this QR code.',
        label: 'Fake ID Card',
      };
    case 'mismatch':
      return {
        tone: 'error',
        icon: 'sync-problem',
        title: 'QR Does Not Match Record',
        text: 'This vendor is registered, but the QR is outdated or altered. A newer ID may have been issued.',
        label: 'Mismatch',
      };
    case 'revoked':
      return {
        tone: 'error',
        icon: 'block',
        title: 'Pass Revoked',
        text: "This vendor's pass has been revoked by the City Market office.",
        label: 'Revoked',
      };
  }
}

export function actionContent(status: PassStatus): ActionContent {
  switch (status) {
    case 'valid':
      return { action: 'inspected', label: 'Log Verified Inspection', icon: 'task-alt', variant: 'primary', doneLabel: 'Inspection logged' };
    case 'expired':
      return {
        action: 'renewal-flagged',
        label: 'Flag for Renewal',
        icon: 'notification-important',
        variant: 'warning',
        doneLabel: 'Flagged for renewal',
      };
    case 'not-registered':
      return { action: 'reported', label: 'Report Unregistered ID', icon: 'report', variant: 'danger', doneLabel: 'Reported' };
    case 'id-mismatch':
      return { action: 'reported', label: 'Report Fake ID', icon: 'report', variant: 'danger', doneLabel: 'Reported' };
    case 'tampered':
    case 'mismatch':
    case 'revoked':
      return { action: 'reported', label: 'Report Invalid ID', icon: 'report', variant: 'danger', doneLabel: 'Reported' };
  }
}

/**
 * True for the statuses whose follow-up is a report (the captured photo may be sent with it):
 * exactly the backend's `ACTION_STATUSES.reported` (citypass-backend/functions/src/scans/record-scan-action.ts).
 */
export function isReportable(status: PassStatus): boolean {
  return actionContent(status).action === 'reported';
}

/** The last row of the vendor card: QR Checksum MATCHED / MISMATCH, or "Checked by" for a typed ID. */
export function checksumRow(status: PassStatus, method: ScanMethod): { label: string; value: string } {
  if (method === 'manual') return { label: 'Checked by', value: 'Manual ID entry' };
  return { label: 'QR Checksum', value: status === 'mismatch' ? 'MISMATCH' : 'MATCHED' };
}

/** "Expired On" for a lapsed pass; "Valid Until" otherwise (revoked and mismatch show the stored expiry). */
export function expiryLabel(status: PassStatus): string {
  return status === 'expired' ? 'Expired On' : 'Valid Until';
}

export type OwnerStatusContent = { label: string; variant: 'success' | 'warning' | 'error' };

/** The Vendor profile's pass-status badge for a QR owner. */
export function ownerStatusContent(status: OwnerStatus): OwnerStatusContent {
  switch (status) {
    case 'valid':
      return { label: 'Valid', variant: 'success' };
    case 'expired':
      return { label: 'Expired', variant: 'warning' };
    case 'revoked':
      return { label: 'Revoked', variant: 'error' };
  }
}

/** The unverified card's title and note: a bad QR, an unknown QR ID, or an unknown typed ID. */
export function unverifiedContent(status: PassStatus, method: ScanMethod): { title: string; note: string } {
  if (method === 'manual') {
    return {
      title: 'Unverified Vendor ID',
      note: 'This printed ID may be counterfeit, altered, or not yet registered in the Cebu City Market records.',
    };
  }
  if (status === 'tampered') return { title: 'Fake Details', note: 'This QR code is not a valid CityPass code.' };
  return {
    title: 'Unverified QR Payload',
    note: 'This printed ID may be counterfeit, altered, or not yet registered in the Cebu City Market records.',
  };
}

/** The list title: vendor name, else the checked ID, else "Fake QR Code". */
export function historyTitle(result: Pick<ScanResult, 'vendor' | 'checkedId'>): string {
  return result.vendor?.fullName || result.checkedId || 'Fake QR Code';
}

/** Printed-card fields in card order, with their labels (capture review and result comparison). */
export const CARD_FIELDS: readonly { field: CardField; label: string }[] = [
  { field: 'vendorId', label: 'Vendor ID' },
  { field: 'fullName', label: 'Name' },
  { field: 'associationName', label: 'Association' },
  { field: 'businessType', label: 'Business type' },
  { field: 'expiryDate', label: 'Valid until' },
];

export const NOT_READ = 'Not read';

export type FieldCheckContent = { symbol: string; text: string; tone: StatusTone | 'neutral' };

/** ✓ match / ✗ does not match / – not read (symbol plus words: colour is never the only signal). */
export function fieldCheckContent(status: FieldCheckStatus): FieldCheckContent {
  switch (status) {
    case 'match':
      return { symbol: '✓', text: 'Matches', tone: 'success' };
    case 'mismatch':
      return { symbol: '✗', text: 'Does not match', tone: 'error' };
    case 'unread':
      return { symbol: '–', text: NOT_READ, tone: 'neutral' };
  }
}
