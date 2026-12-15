/**
 * Retention of the captured ID-card photo for a report (scan-report-photo D3). Pure: the file
 * operations are injected, so every rule is unit tested with a fake.
 *
 * - One **candidate**: the last captured photo of the check in progress (before its scan ID is
 *   known). A photo whose reading had a Vendor ID (`preferred`) is not replaced by a later one
 *   without; otherwise the newer photo wins. Replaced photos are deleted.
 * - One **slot** `{ scanId, uri }`: the photo kept for a reportable result. It lives in the app
 *   cache until the result screen is left (`release`) or the report is sent (`consume`).
 * - Valid and expired results never keep a photo (`attach` deletes it).
 * - `release` deletes after one tick; a `retain` in between cancels it (StrictMode / remounts).
 *   A photo attached to an already released scan ID is deleted at once (a late parallel photo).
 * - The photo is never part of `ScanResult`, history, storage or logs.
 */
import type { PassStatus } from '@/services/scans';

import { isReportable } from './scan-status';

export type ReportPhotoFiles = {
  /** Moves the photo at `uri` into the app's report-photo cache for `scanId`; returns its new URI. */
  adopt(uri: string, scanId: string): string;
  /** Deletes the photo. Never throws. */
  remove(uri: string): void;
};

/** Runs `fn` later (one tick); returns a cancel function. */
export type Scheduler = (fn: () => void) => () => void;

/**
 * How many released scan IDs are remembered (to delete a late parallel photo at once). Only the
 * most recent results can still receive one, so older IDs are forgotten instead of growing the set
 * for the whole session.
 */
export const MAX_RELEASED_IDS = 20;

const nextTick: Scheduler = (fn) => {
  const timer = setTimeout(fn, 0);
  return () => clearTimeout(timer);
};

export type ReportPhotoStore = {
  offerCandidate(uri: string, options?: { preferred?: boolean }): void;
  discardCandidate(): void;
  /**
   * Keeps the candidate (or `uri`) for `scanId` when `status` is reportable or `off-site` (a valid
   * check logged as off-site, off-site-vending-report); deletes it otherwise.
   */
  attach(scanId: string, status: PassStatus | 'off-site', uri?: string): void;
  /** The kept photo's URI for `scanId`, or null. */
  get(scanId: string): string | null;
  subscribe(listener: () => void): () => void;
  retain(scanId: string): void;
  release(scanId: string): void;
  /** Deletes the photo of `scanId` after a successful report. */
  consume(scanId: string): void;
  /** Deletes everything (sign-out or a user change). */
  clear(): void;
};

export function createReportPhotoStore(fs: ReportPhotoFiles, schedule: Scheduler = nextTick): ReportPhotoStore {
  let candidate: { uri: string; preferred: boolean } | null = null;
  let slot: { scanId: string; uri: string } | null = null;
  const retained = new Map<string, number>();
  const pendingRelease = new Map<string, () => void>();
  const released = new Set<string>();
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of [...listeners]) listener();
  };

  const dropSlot = (scanId?: string) => {
    if (!slot || (scanId !== undefined && slot.scanId !== scanId)) return;
    fs.remove(slot.uri);
    slot = null;
    emit();
  };

  return {
    offerCandidate(uri, { preferred = false } = {}) {
      if (candidate && candidate.uri === uri) {
        candidate = { uri, preferred: candidate.preferred || preferred };
        return;
      }
      if (candidate?.preferred && !preferred) {
        fs.remove(uri);
        return;
      }
      if (candidate) fs.remove(candidate.uri);
      candidate = { uri, preferred };
    },

    discardCandidate() {
      if (!candidate) return;
      fs.remove(candidate.uri);
      candidate = null;
    },

    attach(scanId, status, uri) {
      let photo = uri;
      if (photo === undefined) {
        photo = candidate?.uri;
        candidate = null;
      }
      if (photo === undefined) return;
      if ((status !== 'off-site' && !isReportable(status)) || released.has(scanId)) {
        fs.remove(photo);
        return;
      }
      let adopted: string;
      try {
        adopted = fs.adopt(photo, scanId);
      } catch {
        fs.remove(photo);
        return;
      }
      if (slot && slot.uri !== adopted) fs.remove(slot.uri);
      slot = { scanId, uri: adopted };
      emit();
    },

    get(scanId) {
      return slot?.scanId === scanId ? slot.uri : null;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    retain(scanId) {
      retained.set(scanId, (retained.get(scanId) ?? 0) + 1);
      pendingRelease.get(scanId)?.();
      pendingRelease.delete(scanId);
    },

    release(scanId) {
      const count = (retained.get(scanId) ?? 0) - 1;
      if (count > 0) {
        retained.set(scanId, count);
        return;
      }
      retained.delete(scanId);
      pendingRelease.get(scanId)?.();
      pendingRelease.set(
        scanId,
        schedule(() => {
          pendingRelease.delete(scanId);
          if (retained.has(scanId)) return;
          released.delete(scanId);
          released.add(scanId);
          if (released.size > MAX_RELEASED_IDS) released.delete(released.values().next().value as string);
          dropSlot(scanId);
        }),
      );
    },

    consume(scanId) {
      dropSlot(scanId);
    },

    clear() {
      for (const cancel of pendingRelease.values()) cancel();
      pendingRelease.clear();
      retained.clear();
      released.clear();
      if (candidate) fs.remove(candidate.uri);
      candidate = null;
      dropSlot();
    },
  };
}
