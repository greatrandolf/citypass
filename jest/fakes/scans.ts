/** TEST-ONLY in-memory ScanService (replaces the callables in Jest). Follows the backend rules. */
import {
  ScanError,
  type FieldCheck,
  type OwnerStatus,
  type PassStatus,
  type PrintedCard,
  type RecordActionOptions,
  type RecordedAction,
  type ScanAction,
  type ScanResult,
  type ScanService,
} from '@/services/scans';
import { normalizeOcrVendorId } from '@/utils/card-ocr';
import { isCityPassShaped, unverifiedVendorId } from '@/utils/qr-payload';

import { FAKE_QR_SIGNATURE, FAKE_VENDORS, type FakeVendor } from './data';

export type FakeScanService = ScanService & {
  /** Next verifyQr/recordAction call rejects with `error`. */
  __failNext(error: Error): void;
  /** verifyQr calls stay pending until `release()` is called. */
  __hold(): { release: () => void };
  __reset(): void;
  readonly __calls: {
    verifyQr: string[];
    /** The printed Vendor ID of each verifyQr call, in order (undefined when none was sent). */
    verifyQrPrintedIds: (string | undefined)[];
    /** The card details of each verifyQr call (undefined for a typed ID or none). */
    verifyQrCards: (PrintedCard | undefined)[];
    recordAction: [string, ScanAction][];
    /** The options of each recordAction call, in order (`photoUri` when a photo was sent). */
    recordActionOptions: (RecordActionOptions | undefined)[];
    /** The URIs passed to prepareReportPhoto, in order. */
    prepareReportPhoto: string[];
  };
  /** Next prepareReportPhoto call rejects with `photo-rejected`. */
  __failNextPrepare(): void;
  /** Marks a scan as reported on the "server" (a lost response: the next report gets `already-recorded`). */
  __markRecorded(scanId: string): void;
  /**
   * ci-pending-status: what the "server" reports as `locationVerified` for this vendor's results
   * (any result that has the vendor). Undefined (the default) = an older backend: no key.
   */
  __setLocationVerified(vendorId: string, value: boolean | undefined): void;
};

const FITS: Record<ScanAction, readonly PassStatus[]> = {
  inspected: ['valid'],
  'renewal-flagged': ['expired'],
  reported: ['not-registered', 'tampered', 'mismatch', 'revoked', 'id-mismatch'],
};

function summary(v: FakeVendor) {
  return {
    id: v.id,
    fullName: v.fullName,
    associationName: v.associationName,
    businessType: v.businessType,
    expiryDate: v.expiryDate,
    photoPath: v.photoPath,
  };
}

/** The owner's pass status from its manual-lookup status (the doc alone). */
function ownerStatusOf(v: FakeVendor): OwnerStatus {
  return v.lookupStatus === 'revoked' || v.lookupStatus === 'expired' ? v.lookupStatus : 'valid';
}

const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/** Simplified server comparison (exact after normalizing; the real OCR tolerance is backend-tested). */
function compareFake(card: PrintedCard, v: FakeVendor): FieldCheck[] {
  const text = (value: string | undefined, recorded: string) =>
    value === undefined ? 'unread' : norm(value) === norm(recorded) ? 'match' : 'mismatch';
  return [
    { field: 'vendorId', status: card.vendorId === v.id ? 'match' : 'mismatch' },
    { field: 'fullName', status: text(card.fullName, v.fullName) },
    { field: 'associationName', status: text(card.associationName, v.associationName) },
    { field: 'businessType', status: text(card.businessType, v.businessType) },
    { field: 'expiryDate', status: card.expiryDate === undefined ? 'unread' : card.expiryDate === v.expiryDate ? 'match' : 'mismatch' },
  ];
}

export function createFakeScanService(): FakeScanService {
  let pendingFailure: Error | null = null;
  let gate: Promise<void> | null = null;
  let seq = 0;
  const scans = new Map<string, { status: PassStatus; action?: ScanAction }>();
  const calls: FakeScanService['__calls'] = {
    verifyQr: [],
    verifyQrPrintedIds: [],
    verifyQrCards: [],
    recordAction: [],
    recordActionOptions: [],
    prepareReportPhoto: [],
  };
  let failPrepare = false;
  const locationVerified = new Map<string, boolean>();

  async function begin() {
    if (gate) await gate;
    const failure = pendingFailure;
    pendingFailure = null;
    if (failure) throw failure;
  }

  function save(
    status: PassStatus,
    method: 'qr' | 'manual',
    vendor: FakeVendor | undefined,
    checkedId: string | null,
    printedId: string | null = null,
    card?: PrintedCard,
    fieldChecks?: FieldCheck[],
  ): ScanResult {
    const scanId = `scan-${++seq}`;
    scans.set(scanId, { status });
    const result: ScanResult = {
      scanId,
      status,
      method,
      vendor: vendor ? summary(vendor) : null,
      checkedId: vendor?.id ?? checkedId,
      checkedAt: new Date().toISOString(),
      printedId,
    };
    if (status === 'id-mismatch' && vendor) result.ownerStatus = ownerStatusOf(vendor);
    if (fieldChecks) result.fieldChecks = fieldChecks;
    if (card) result.cardRead = { ...card };
    const verified = vendor ? locationVerified.get(vendor.id) : undefined;
    if (verified !== undefined) result.locationVerified = verified;
    return result;
  }

  return {
    __calls: calls,
    __failNext(error) {
      pendingFailure = error;
    },
    __hold() {
      let release: () => void = () => undefined;
      gate = new Promise<void>((r) => {
        release = () => {
          gate = null;
          r();
        };
      });
      return { release };
    },
    __reset() {
      pendingFailure = null;
      gate = null;
      seq = 0;
      scans.clear();
      calls.verifyQr.length = 0;
      calls.verifyQrPrintedIds.length = 0;
      calls.verifyQrCards.length = 0;
      calls.recordAction.length = 0;
      calls.recordActionOptions.length = 0;
      calls.prepareReportPhoto.length = 0;
      failPrepare = false;
      locationVerified.clear();
    },
    __failNextPrepare() {
      failPrepare = true;
    },
    __markRecorded(scanId) {
      const scan = scans.get(scanId);
      if (scan) scan.action = 'reported';
    },
    __setLocationVerified(vendorId, value) {
      if (value === undefined) locationVerified.delete(vendorId);
      else locationVerified.set(vendorId, value);
    },

    async verifyQr(token, printed) {
      const card = typeof printed === 'object' ? printed : undefined;
      const printedId = typeof printed === 'string' ? printed : card ? normalizeOcrVendorId(card.vendorId) : undefined;
      calls.verifyQr.push(token);
      calls.verifyQrPrintedIds.push(printedId);
      calls.verifyQrCards.push(card);
      await begin();
      if (printedId !== undefined && !/^CEB-VND-\d{4}-\d{4}$/.test(printedId)) throw new ScanError('invalid-id');
      const pid = printedId ?? null;
      // Fake "signature" check: CityPass shape, a readable vendor ID and the fake signature.
      const id = isCityPassShaped(token) && token.endsWith(`.${FAKE_QR_SIGNATURE}`) ? unverifiedVendorId(token) : null;
      if (!id) return save('tampered', 'qr', undefined, null, pid, card);
      const vendor = FAKE_VENDORS.find((v) => v.id === id);
      const checks = card && vendor ? compareFake({ ...card, vendorId: pid ?? card.vendorId }, vendor) : undefined;
      if (pid && pid !== id) {
        return vendor
          ? save('id-mismatch', 'qr', vendor, id, pid, card, checks)
          : save('not-registered', 'qr', undefined, pid, pid, card);
      }
      if (!vendor) return save('not-registered', 'qr', undefined, pid ?? id, pid, card);
      if (checks?.some((c) => c.status === 'mismatch')) return save('id-mismatch', 'qr', vendor, id, pid, card, checks);
      return save(vendor.qrStatus, 'qr', vendor, pid ?? id, pid, card, checks);
    },

    async recordAction(scanId, action, options): Promise<RecordedAction> {
      calls.recordAction.push([scanId, action]);
      calls.recordActionOptions.push(options ? { ...options } : undefined);
      await begin();
      const scan = scans.get(scanId);
      if (!scan) throw new ScanError('not-found');
      if (scan.action || !FITS[action].includes(scan.status)) throw new ScanError('already-recorded');
      // Same as the server: a photo is only accepted with a report.
      const withPhoto = options?.photoUri !== undefined || options?.photoBase64 !== undefined;
      if (withPhoto && action !== 'reported') throw new ScanError('photo-rejected');
      scan.action = action;
      const recorded: RecordedAction = { action, actionAt: new Date().toISOString() };
      if (withPhoto) recorded.withPhoto = true;
      return recorded;
    },

    async prepareReportPhoto(uri) {
      calls.prepareReportPhoto.push(uri);
      if (failPrepare) {
        failPrepare = false;
        throw new ScanError('photo-rejected');
      }
      // Synthetic "JPEG" (not a real image).
      return `/9j/prepared-${uri.split('/').pop() ?? 'photo'}`;
    },

    async photoUrl(path) {
      return `https://example.test/${path}`;
    },
  };
}
