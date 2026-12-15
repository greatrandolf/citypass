/**
 * Firebase implementation of `ScanService`: the `verifyPass` and `recordScanAction` callables plus
 * Storage download URLs. The SDK access is injected so this is unit tested without Firebase.
 * A report photo is sent as base64 in the `recordScanAction` call (scan-report-photo Amendment A1):
 * the app never writes to Storage.
 */
import type { CallFn } from '@/services/firebase/callables';
import type { PassVendorSummaryDto, ReportLocationDto, ScanActionDto, VerifyPassDto } from '@/services/firebase/dto';
import { toScanError } from '@/services/firebase/errors';
import type { PreparedReportJpeg } from '@/services/firebase/report-jpeg';
import {
  ScanError,
  type PrintedCard,
  type RecordActionOptions,
  type RecordedAction,
  type ScanMethod,
  type ScanResult,
  type ScanService,
  type ScanVendor,
} from '@/services/scans';
import { unverifiedVendorId } from '@/utils/qr-payload';

export type ScanBackend = {
  call: CallFn;
  downloadUrl(path: string): Promise<string>;
  /** Resizes the photo at a local URI to the report JPEG (base64), with a temp-file cleanup. */
  prepareReportJpeg(uri: string): Promise<PreparedReportJpeg>;
};

function toRecorded(res: ScanActionDto): RecordedAction {
  const recorded: RecordedAction = { action: res.action, actionAt: res.actionAt };
  if (res.reportPhoto === true) recorded.withPhoto = true;
  return recorded;
}

/**
 * The optional report note and location of a `recordScanAction` request (inspector-reports-log D8,
 * D9). A blank note is not sent; nothing is added when neither is given, so a plain report is still
 * `{ scanId, action }` only.
 */
export function reportExtras(options: RecordActionOptions | undefined): { reportNote?: string; reportLocation?: ReportLocationDto } {
  const extras: { reportNote?: string; reportLocation?: ReportLocationDto } = {};
  const note = options?.note?.trim();
  if (note) extras.reportNote = note;
  const loc = options?.location;
  if (loc) {
    extras.reportLocation = loc.accuracyM === undefined ? { lat: loc.lat, lng: loc.lng } : { lat: loc.lat, lng: loc.lng, accuracyM: loc.accuracyM };
  }
  return extras;
}

function toVendor(dto: PassVendorSummaryDto): ScanVendor {
  return {
    id: dto.id,
    fullName: dto.fullName,
    associationName: dto.associationName,
    businessType: dto.businessType,
    expiryDate: dto.expiryDate,
    photoPath: dto.photoPath ?? null,
  };
}

/**
 * Maps a callable result; `fallbackId` is the ID shown when the server returned no vendor, and
 * `cardRead` the details read from the card for this check (kept with the result, never sent back).
 */
export function toScanResult(
  dto: VerifyPassDto,
  method: ScanMethod,
  fallbackId: string | null,
  cardRead?: PrintedCard,
): ScanResult {
  const vendor = dto.vendor ? toVendor(dto.vendor) : null;
  const result: ScanResult = {
    scanId: dto.scanId,
    status: dto.status,
    method,
    vendor,
    // A tampered QR is unreadable by definition: never show an ID read from its payload.
    checkedId: vendor?.id ?? (dto.status === 'tampered' ? null : fallbackId),
    checkedAt: dto.checkedAt,
    printedId: dto.printedId ?? null,
  };
  if (dto.status === 'id-mismatch' && dto.ownerStatus) result.ownerStatus = dto.ownerStatus;
  if (dto.fieldChecks) result.fieldChecks = dto.fieldChecks.map(({ field, status }) => ({ field, status }));
  if (cardRead) result.cardRead = { ...cardRead };
  // Only an explicit boolean counts: anything else (older backend) is "unknown" and shown as before.
  if (typeof dto.locationVerified === 'boolean') result.locationVerified = dto.locationVerified;
  if (dto.offSite) {
    result.offSite = { distanceM: dto.offSite.distanceM, limitM: dto.offSite.limitM };
    // The server already logged this check as a report: there is no follow-up left to record.
    result.recorded = { action: 'reported', actionAt: dto.checkedAt };
  }
  return result;
}

export function createFirebaseScanService({ call, downloadUrl, prepareReportJpeg }: ScanBackend): ScanService {
  return {
    async verifyQr(token, printed, scanLocation) {
      try {
        const card = typeof printed === 'object' ? printed : undefined;
        const printedId = typeof printed === 'string' ? printed : card?.vendorId;
        const base = card ? { token, printed: card } : printedId === undefined ? { token } : { token, printedId };
        const req = scanLocation ? { ...base, scanLocation } : base;
        const res = await call('verifyPass', req);
        // A QR without a vendor shows the printed ID that was checked, else the ID in the payload.
        return toScanResult(res, 'qr', printedId ?? unverifiedVendorId(token), card);
      } catch (error) {
        throw toScanError(error);
      }
    },

    async recordAction(scanId, action, options) {
      const extras = reportExtras(options);
      if (options?.photoBase64 !== undefined) {
        // Already prepared (the report outbox): sent as is.
        try {
          const reportPhoto = { contentType: 'image/jpeg' as const, data: options.photoBase64 };
          return toRecorded(await call('recordScanAction', { scanId, action, reportPhoto, ...extras }));
        } catch (error) {
          throw toScanError(error, 'action-photo');
        }
      }
      if (options?.photoUri === undefined) {
        try {
          return toRecorded(await call('recordScanAction', { scanId, action, ...extras }));
        } catch (error) {
          throw toScanError(error, 'action');
        }
      }
      let prepared: PreparedReportJpeg;
      try {
        prepared = await prepareReportJpeg(options.photoUri);
      } catch {
        // No resize module in this build, or the file is unreadable: retrying would not help.
        throw new ScanError('photo-rejected');
      }
      try {
        const reportPhoto = { contentType: 'image/jpeg' as const, data: prepared.base64 };
        return toRecorded(await call('recordScanAction', { scanId, action, reportPhoto, ...extras }));
      } catch (error) {
        throw toScanError(error, 'action-photo');
      } finally {
        prepared.cleanup();
      }
    },

    async prepareReportPhoto(uri) {
      let prepared: PreparedReportJpeg;
      try {
        prepared = await prepareReportJpeg(uri);
      } catch {
        throw new ScanError('photo-rejected');
      }
      try {
        return prepared.base64;
      } finally {
        prepared.cleanup();
      }
    },

    photoUrl(path) {
      return downloadUrl(path);
    },
  };
}
