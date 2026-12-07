/**
 * The on-device check-in outbox (plan M8): every capture is saved as `{clientRequestId}.json`
 * (metadata) and `{clientRequestId}.jpg` (the resized photo) before the first send, so nothing is
 * lost on a poor signal. Pure: the file operations are injected (`services/check-in-outbox-files.ts`
 * on the phone, a no-op on web, an in-memory fake in Jest).
 */
import type { CheckInErrorReason, Rating } from '@/services/sweepers';

export type CheckInOutboxFiles = {
  /** The IDs of the stored items (one per `.json` file). */
  list(): Promise<string[]>;
  /** The `.json` text, or null when missing or unreadable. */
  readMeta(id: string): Promise<string | null>;
  /** The `.jpg` bytes as base64, or null when missing or unreadable. */
  readPhoto(id: string): Promise<string | null>;
  /** Writes the photo, then the metadata (so a listed item always has its photo). Rejects when it cannot. */
  write(id: string, meta: string, photoBase64: string): Promise<void>;
  /** Rewrites the metadata only. Rejects when it cannot. */
  writeMeta(id: string, meta: string): Promise<void>;
  /** Deletes the `.json` and the `.jpg`. Never rejects. */
  remove(id: string): Promise<void>;
};

/** Items older than this (by capture time) are deleted at app start. */
export const OUTBOX_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type OutboxLocation = { lat: number; lng: number; accuracyM: number };

export type OutboxItem = {
  version: 1;
  clientRequestId: string;
  routeId: string;
  /** For messages ("Route N") without loading the route. */
  routeNumber: number;
  routeLabel: string;
  /** The signed-in user who captured it; another user's sign-in deletes it. */
  ownerUid: string;
  /** Device ISO time of the capture. */
  capturedAt: string;
  rating: Rating;
  location: OutboxLocation;
  /** Sends tried so far. */
  attempts: number;
  /** How the last send failed (null before the first send). Final failures are never kept. */
  lastOutcome: 'retry' | 'fixable' | null;
  lastReason: CheckInErrorReason | null;
};

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The item in `json`, or null when it is not a valid version-1 item. */
export function parseOutboxItem(json: string | null): OutboxItem | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(raw) || raw.version !== 1) return null;
  const loc = raw.location;
  if (
    typeof raw.clientRequestId !== 'string' ||
    !UUID_V4.test(raw.clientRequestId) ||
    typeof raw.routeId !== 'string' ||
    !finite(raw.routeNumber) ||
    typeof raw.routeLabel !== 'string' ||
    typeof raw.ownerUid !== 'string' ||
    typeof raw.capturedAt !== 'string' ||
    Number.isNaN(Date.parse(raw.capturedAt)) ||
    !finite(raw.rating) ||
    !Number.isInteger(raw.rating) ||
    raw.rating < 1 ||
    raw.rating > 5 ||
    !isObject(loc) ||
    !finite(loc.lat) ||
    !finite(loc.lng) ||
    !finite(loc.accuracyM) ||
    !finite(raw.attempts)
  ) {
    return null;
  }
  const lastOutcome = raw.lastOutcome === 'retry' || raw.lastOutcome === 'fixable' ? raw.lastOutcome : null;
  return {
    version: 1,
    clientRequestId: raw.clientRequestId,
    routeId: raw.routeId,
    routeNumber: raw.routeNumber,
    routeLabel: raw.routeLabel,
    ownerUid: raw.ownerUid,
    capturedAt: raw.capturedAt,
    rating: raw.rating as Rating,
    location: { lat: loc.lat, lng: loc.lng, accuracyM: loc.accuracyM },
    attempts: raw.attempts,
    lastOutcome,
    lastReason: typeof raw.lastReason === 'string' ? (raw.lastReason as CheckInErrorReason) : null,
  };
}

export function serializeOutboxItem(item: OutboxItem): string {
  return JSON.stringify(item);
}

/** Splits loaded items into kept ones and ones to delete: older than 24 h, or of another user. */
export function partitionOutbox(
  items: readonly OutboxItem[],
  { now, ownerUid }: { now: number; ownerUid: string | null },
): { keep: OutboxItem[]; expired: OutboxItem[]; foreign: OutboxItem[] } {
  const keep: OutboxItem[] = [];
  const expired: OutboxItem[] = [];
  const foreign: OutboxItem[] = [];
  for (const item of items) {
    const captured = Date.parse(item.capturedAt);
    if (now - captured > OUTBOX_MAX_AGE_MS) expired.push(item);
    else if (ownerUid !== null && item.ownerUid !== ownerUid) foreign.push(item);
    else keep.push(item);
  }
  return { keep, expired, foreign };
}

/** "1 unsent check-in older than 24 hours was deleted." */
export function expiredNotice(count: number): string {
  return count === 1
    ? '1 unsent check-in older than 24 hours was deleted.'
    : `${count} unsent check-ins older than 24 hours were deleted.`;
}

/** "1 check-in not sent yet" / "2 check-ins not sent yet". */
export function pendingText(count: number): string {
  return `${count} ${count === 1 ? 'check-in' : 'check-ins'} not sent yet`;
}

/** The Account screen note (plan M8). */
export function signedOutPendingText(count: number): string {
  return count === 1
    ? 'You have 1 check-in not sent yet. It is sent after you sign in again.'
    : `You have ${count} check-ins not sent yet. They are sent after you sign in again.`;
}

export type CheckInOutbox = {
  /** Every valid item, oldest capture first. Unreadable items (no valid `.json` or no `.jpg`) are deleted. */
  load(): Promise<OutboxItem[]>;
  add(item: OutboxItem, photoBase64: string): Promise<void>;
  update(item: OutboxItem): Promise<void>;
  photo(id: string): Promise<string | null>;
  remove(id: string): Promise<void>;
};

export function createCheckInOutbox(files: CheckInOutboxFiles): CheckInOutbox {
  return {
    async load() {
      const items: OutboxItem[] = [];
      for (const id of await files.list()) {
        const item = parseOutboxItem(await files.readMeta(id));
        if (!item || item.clientRequestId !== id) {
          await files.remove(id);
          continue;
        }
        items.push(item);
      }
      return items.sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt));
    },
    add(item, photoBase64) {
      return files.write(item.clientRequestId, serializeOutboxItem(item), photoBase64);
    },
    update(item) {
      return files.writeMeta(item.clientRequestId, serializeOutboxItem(item));
    },
    photo(id) {
      return files.readPhoto(id);
    },
    remove(id) {
      return files.remove(id);
    },
  };
}
