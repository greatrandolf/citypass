/**
 * The on-device report outbox (inspector-reports-log D10): a report that could not be sent is kept
 * as `{scanId}.json` (metadata) and, when it has one, `{scanId}.jpg` (the prepared report JPEG), so
 * it is not lost on a poor signal. Separate from the check-in outbox. Pure: the file operations are
 * injected (`services/report-outbox-files.ts` on the phone, in memory on web and in Jest).
 */
import type { PassStatus, ReportLocation, ScanErrorCode } from '@/services/scans';

export type ReportOutboxFiles = {
  /** The IDs of the stored items (one per `.json` file). */
  list(): Promise<string[]>;
  /** Every stored photo (`.jpg` file): its ID and last write time in ms (null when unknown). */
  listPhotos(): Promise<{ id: string; modifiedAt: number | null }[]>;
  /** The `.json` text, or null when missing or unreadable. */
  readMeta(id: string): Promise<string | null>;
  /** The `.jpg` bytes as base64, or null when missing or unreadable. */
  readPhoto(id: string): Promise<string | null>;
  /** Writes the photo (when given), then the metadata (so a listed item always has its photo). Rejects when it cannot. */
  write(id: string, meta: string, photoBase64: string | null): Promise<void>;
  /** Rewrites the metadata only. Rejects when it cannot. */
  writeMeta(id: string, meta: string): Promise<void>;
  /** Deletes the `.jpg` only (a report sent without its photo). Never rejects. */
  removePhoto(id: string): Promise<void>;
  /** Deletes the `.json` and the `.jpg`. Never rejects. */
  remove(id: string): Promise<void>;
};

/** Items older than this (by report time) are deleted when the outbox loads (D10, Q3). */
export const REPORT_OUTBOX_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type ReportOutboxItem = {
  version: 1;
  scanId: string;
  /** The signed-in user who reported; another user's sign-in deletes it. */
  ownerUid: string;
  status: PassStatus;
  /** What the history shows for it, e.g. "Fake ID Card · CEB-VND-2026-0418" (no personal details beyond the card). */
  label: string;
  note: string | null;
  location: ReportLocation | null;
  /** True while the prepared photo is kept with the item. */
  hasPhoto: boolean;
  /** Device ISO time of the Report tap. */
  createdAt: string;
  /** Sends tried so far. */
  attempts: number;
  /** How the last send failed (null before the first send). Final failures are never kept. */
  lastOutcome: 'retry' | 'fixable' | null;
  lastError: ScanErrorCode | null;
};

/** Firestore auto IDs (and the test fake's `scan-N`); anything else never becomes a path segment. */
export const SAFE_SCAN_ID = /^[A-Za-z0-9_-]{1,128}$/;

const PASS_STATUSES: readonly PassStatus[] = ['valid', 'expired', 'tampered', 'not-registered', 'revoked', 'mismatch', 'id-mismatch'];
const ERROR_CODES: readonly ScanErrorCode[] = [
  'network',
  'not-authorized',
  'invalid-id',
  'already-recorded',
  'not-owner',
  'not-found',
  'upload',
  'photo-rejected',
];

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parseLocation(raw: unknown): ReportLocation | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (!isObject(raw) || !finite(raw.lat) || !finite(raw.lng)) return undefined;
  if (raw.accuracyM !== undefined && !finite(raw.accuracyM)) return undefined;
  return finite(raw.accuracyM) ? { lat: raw.lat, lng: raw.lng, accuracyM: raw.accuracyM } : { lat: raw.lat, lng: raw.lng };
}

/** The item in `json`, or null when it is not a valid version-1 item. */
export function parseReportOutboxItem(json: string | null): ReportOutboxItem | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.version !== 1) return null;
  const location = parseLocation(raw.location);
  if (
    typeof raw.scanId !== 'string' ||
    !SAFE_SCAN_ID.test(raw.scanId) ||
    typeof raw.ownerUid !== 'string' ||
    !raw.ownerUid ||
    typeof raw.status !== 'string' ||
    !PASS_STATUSES.includes(raw.status as PassStatus) ||
    typeof raw.label !== 'string' ||
    (raw.note !== null && raw.note !== undefined && typeof raw.note !== 'string') ||
    location === undefined ||
    typeof raw.hasPhoto !== 'boolean' ||
    typeof raw.createdAt !== 'string' ||
    Number.isNaN(Date.parse(raw.createdAt)) ||
    !finite(raw.attempts)
  ) {
    return null;
  }
  const lastOutcome = raw.lastOutcome === 'retry' || raw.lastOutcome === 'fixable' ? raw.lastOutcome : null;
  const lastError = ERROR_CODES.includes(raw.lastError as ScanErrorCode) ? (raw.lastError as ScanErrorCode) : null;
  return {
    version: 1,
    scanId: raw.scanId,
    ownerUid: raw.ownerUid,
    status: raw.status as PassStatus,
    label: raw.label,
    note: typeof raw.note === 'string' && raw.note ? raw.note : null,
    location,
    hasPhoto: raw.hasPhoto,
    createdAt: raw.createdAt,
    attempts: raw.attempts,
    lastOutcome,
    lastError,
  };
}

export function serializeReportOutboxItem(item: ReportOutboxItem): string {
  return JSON.stringify(item);
}

/** Splits loaded items into kept ones and ones to delete: older than 24 h, or of another user. */
export function partitionReportOutbox(
  items: readonly ReportOutboxItem[],
  { now, ownerUid }: { now: number; ownerUid: string | null },
): { keep: ReportOutboxItem[]; expired: ReportOutboxItem[]; foreign: ReportOutboxItem[] } {
  const keep: ReportOutboxItem[] = [];
  const expired: ReportOutboxItem[] = [];
  const foreign: ReportOutboxItem[] = [];
  for (const item of items) {
    if (now - Date.parse(item.createdAt) > REPORT_OUTBOX_MAX_AGE_MS) expired.push(item);
    else if (ownerUid !== null && item.ownerUid !== ownerUid) foreign.push(item);
    else keep.push(item);
  }
  return { keep, expired, foreign };
}

/** "1 unsent report older than 24 hours was deleted." */
export function reportExpiredNotice(count: number): string {
  return count === 1
    ? '1 unsent report older than 24 hours was deleted.'
    : `${count} unsent reports older than 24 hours were deleted.`;
}

/** "1 report not sent yet" / "2 reports not sent yet". */
export function reportPendingText(count: number): string {
  return `${count} ${count === 1 ? 'report' : 'reports'} not sent yet`;
}

/** The result-screen state of a queued report (D10). */
export const REPORT_NOT_SENT_TEXT = 'Not sent yet. It will be sent when you are back online.';

/** The notice for a report the server refused for good (it was deleted). */
export function reportRejectedText(label: string, reason: string): string {
  return `The report for ${label} could not be sent and was deleted. ${reason}`;
}

export type ReportOutbox = {
  /**
   * Every valid item, oldest first. Unreadable items (no valid `.json`, or another name) are deleted,
   * and so is any photo without a valid item that has a photo, or older than 24 h (`now`).
   */
  load(now?: number): Promise<ReportOutboxItem[]>;
  add(item: ReportOutboxItem, photoBase64: string | null): Promise<void>;
  update(item: ReportOutboxItem): Promise<void>;
  photo(id: string): Promise<string | null>;
  removePhoto(id: string): Promise<void>;
  remove(id: string): Promise<void>;
};

export function createReportOutbox(files: ReportOutboxFiles): ReportOutbox {
  return {
    async load(now = Date.now()) {
      const items: ReportOutboxItem[] = [];
      for (const id of await files.list()) {
        const item = parseReportOutboxItem(await files.readMeta(id));
        if (!item || item.scanId !== id) {
          await files.remove(id);
          continue;
        }
        items.push(item);
      }
      // Fix cycle 1, defect 5: a photo left behind (the app stopped between the .jpg and the .json,
      // or the item has no photo) or older than 24 h is deleted too.
      const withPhoto = new Set(items.filter((i) => i.hasPhoto).map((i) => i.scanId));
      for (const photo of await files.listPhotos()) {
        const old = photo.modifiedAt !== null && now - photo.modifiedAt > REPORT_OUTBOX_MAX_AGE_MS;
        if (!withPhoto.has(photo.id) || old) await files.removePhoto(photo.id);
      }
      return items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    },
    add(item, photoBase64) {
      return files.write(item.scanId, serializeReportOutboxItem(item), item.hasPhoto ? photoBase64 : null);
    },
    update(item) {
      return files.writeMeta(item.scanId, serializeReportOutboxItem(item));
    },
    photo(id) {
      return files.readPhoto(id);
    },
    removePhoto(id) {
      return files.removePhoto(id);
    },
    remove(id) {
      return files.remove(id);
    },
  };
}
