/**
 * The report outbox for the scanner area (inspector-reports-log D10). Loads the items on disk once
 * the session is known, deletes items older than 24 h (with a one-time notice) and items of another
 * user, sends items one at a time per scan, and resends "Not sent yet" items when the app returns
 * to the foreground. Sending runs only for staff who can scan.
 *
 * Outcomes: accepted, or `already-recorded` on a resend (the response was lost) → the item is
 * deleted and the result is marked recorded; network / upload → kept ("Not sent yet");
 * photo-rejected → kept, the row offers "Send without photo"; not-found / not-owner (and any other
 * refusal) → deleted with a notice; not-authorized → the app signs out and the item stays on disk.
 * No coordinates, notes or photo bytes are ever logged.
 */
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { useScanHistory } from '@/hooks/use-scan-history';
import {
  AUTH_ERROR_MESSAGES,
  canUseScanner,
  reportOutboxFiles,
  reportPhotos,
  SCAN_ERROR_MESSAGES,
  ScanError,
  scanService,
  type RecordActionOptions,
  type RecordedAction,
  type ScanErrorCode,
} from '@/services';
import {
  createReportOutbox,
  partitionReportOutbox,
  reportExpiredNotice,
  reportRejectedText,
  type ReportOutboxItem,
} from '@/utils/report-outbox';

export type ReportSendOutcome = 'accepted' | 'retry' | 'fixable' | 'final';

export type ReportSendResult =
  | { outcome: 'accepted'; recorded: RecordedAction }
  | { outcome: Exclude<ReportSendOutcome, 'accepted'>; code: ScanErrorCode | null; message: string };

/** A report the server refused for good (deleted), shown on the scan history. */
export type ReportRejection = { scanId: string; message: string };

export type ReportOutboxValue = {
  /** False when no provider is mounted (the caller sends directly instead). */
  available: boolean;
  /** The items on disk were loaded (and purged). */
  ready: boolean;
  /** The signed-in user's unsent reports, oldest first. */
  items: ReportOutboxItem[];
  /** Scan IDs being sent right now. */
  sending: ReadonlySet<string>;
  /** The last failed result per scan ID (cleared when the item is sent). */
  results: Readonly<Record<string, ReportSendResult>>;
  /** "N unsent reports older than 24 hours were deleted." (once per app start). */
  notice: string | null;
  dismissNotice(): void;
  rejections: ReportRejection[];
  dismissRejection(scanId: string): void;
  /** Keeps a report that could not be sent (with its prepared photo, if any). Rejects when it cannot be written. */
  enqueue(item: ReportOutboxItem, photoBase64: string | null): Promise<void>;
  /** Sends one item (joins the send already running for it). `withoutPhoto` drops its photo first. */
  send(scanId: string, options?: { withoutPhoto?: boolean }): Promise<ReportSendResult>;
  /** Resends every item waiting for a connection (not the ones whose photo was refused). */
  retryAll(): Promise<void>;
};

const outbox = createReportOutbox(reportOutboxFiles);

const notReady = (): Promise<never> => Promise.reject(new Error('Reports cannot be queued here.'));

/** Used when no provider is mounted (e.g. component tests): the caller keeps sending directly. */
const INERT: ReportOutboxValue = {
  available: false,
  ready: false,
  items: [],
  sending: new Set(),
  results: {},
  notice: null,
  dismissNotice: () => undefined,
  rejections: [],
  dismissRejection: () => undefined,
  enqueue: notReady,
  send: notReady,
  retryAll: async () => undefined,
};

const ReportOutboxContext = createContext<ReportOutboxValue | null>(null);

/** The expired-item notice is shown once per app start, even if the provider remounts. */
let expiredNoticeShown = false;

/** Test helper: a fresh "app start". */
export function resetReportOutboxSession(): void {
  expiredNoticeShown = false;
}

/** How a failed report send is handled (D10). */
export function classifyReportError(error: unknown): { outcome: Exclude<ReportSendOutcome, 'accepted'> | 'lost-response' | 'signed-out'; code: ScanErrorCode | null } {
  if (!(error instanceof ScanError)) return { outcome: 'retry', code: null };
  switch (error.code) {
    case 'already-recorded':
      return { outcome: 'lost-response', code: error.code };
    case 'network':
    case 'upload':
      return { outcome: 'retry', code: error.code };
    case 'photo-rejected':
      return { outcome: 'fixable', code: error.code };
    case 'not-authorized':
      return { outcome: 'signed-out', code: error.code };
    default:
      // not-found, not-owner, invalid-id: resending can never succeed.
      return { outcome: 'final', code: error.code };
  }
}

export function ReportOutboxProvider({ children }: { children: ReactNode }) {
  const { status, session, signOut } = useAuth();
  const { markRecorded } = useScanHistory();
  const uid = status === 'signed-in' ? (session?.user.id ?? null) : null;
  // Scan reports come from the Scanner only (`inspector`); a CI-only user never creates or sends any.
  const scanner = status === 'signed-in' && canUseScanner(session?.user.roles);

  const [items, setItems] = useState<ReportOutboxItem[]>([]);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<Record<string, ReportSendResult>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [rejections, setRejections] = useState<ReportRejection[]>([]);

  const itemsRef = useRef<ReportOutboxItem[]>([]);
  const inflight = useRef(new Map<string, Promise<ReportSendResult>>());
  const alive = useRef(true);
  /** The signed-in user now (null when signed out, or while this provider signs out). */
  const uidRef = useRef<string | null>(uid);

  const commitItems = useCallback((next: ReportOutboxItem[]) => {
    itemsRef.current = next;
    if (alive.current) setItems(next);
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    uidRef.current = uid;
  }, [uid]);

  // Load once the session is known, and again when the user changes: purge expired and foreign items.
  useEffect(() => {
    if (status === 'restoring') return;
    let cancelled = false;
    (async () => {
      const loaded = await outbox.load(Date.now());
      const { keep, expired, foreign } = partitionReportOutbox(loaded, { now: Date.now(), ownerUid: uid });
      for (const item of [...expired, ...foreign]) await outbox.remove(item.scanId);
      if (cancelled) return;
      if (expired.length > 0 && !expiredNoticeShown) {
        expiredNoticeShown = true;
        setNotice(reportExpiredNotice(expired.length));
      }
      // Signed out: keep the items on disk but show none.
      commitItems(uid ? keep : []);
      setReady(true);
    })().catch(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [status, uid, commitItems]);

  const setSendingFlag = useCallback((id: string, on: boolean) => {
    if (!alive.current) return;
    setSending((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const recordResult = useCallback((id: string, result: ReportSendResult | null) => {
    if (!alive.current) return;
    setResults((prev) => {
      const next = { ...prev };
      if (result) next[id] = result;
      else delete next[id];
      return next;
    });
  }, []);

  const replaceItem = useCallback(
    (next: ReportOutboxItem) => commitItems(itemsRef.current.map((i) => (i.scanId === next.scanId ? next : i))),
    [commitItems],
  );

  const dropItem = useCallback(
    async (id: string) => {
      commitItems(itemsRef.current.filter((i) => i.scanId !== id));
      await outbox.remove(id);
    },
    [commitItems],
  );

  /**
   * Deletes the items that are now older than 24 h (fix cycle 1, defect 3: not only on load), with
   * the once-per-app-start notice. Returns the IDs it deleted.
   */
  const purgeExpired = useCallback(async (): Promise<Set<string>> => {
    const { keep, expired } = partitionReportOutbox(itemsRef.current, { now: Date.now(), ownerUid: null });
    if (expired.length === 0) return new Set();
    commitItems(keep);
    for (const item of expired) await outbox.remove(item.scanId);
    if (alive.current && !expiredNoticeShown) {
      expiredNoticeShown = true;
      setNotice(reportExpiredNotice(expired.length));
    }
    return new Set(expired.map((i) => i.scanId));
  }, [commitItems]);

  const keepFailed = useCallback(
    async (item: ReportOutboxItem, outcome: 'retry' | 'fixable', code: ScanErrorCode | null): Promise<ReportSendResult> => {
      const kept: ReportOutboxItem = { ...item, attempts: item.attempts + 1, lastOutcome: outcome, lastError: code };
      replaceItem(kept);
      await outbox.update(kept).catch(() => undefined);
      const failed: ReportSendResult = { outcome, code, message: code ? SCAN_ERROR_MESSAGES[code] : SCAN_ERROR_MESSAGES.network };
      recordResult(item.scanId, failed);
      return failed;
    },
    [recordResult, replaceItem],
  );

  const accept = useCallback(
    async (id: string, recorded: RecordedAction): Promise<ReportSendResult> => {
      await dropItem(id);
      markRecorded(id, recorded);
      // Reported: the kept photo (if the result is still open) is no longer needed on this phone.
      reportPhotos.consume(id);
      recordResult(id, null);
      return { outcome: 'accepted', recorded };
    },
    [dropItem, markRecorded, recordResult],
  );

  const runSend = useCallback(
    async (start: ReportOutboxItem, withoutPhoto: boolean): Promise<ReportSendResult> => {
      const id = start.scanId;
      let item = start;
      if (withoutPhoto && item.hasPhoto) {
        item = { ...item, hasPhoto: false };
        await outbox.removePhoto(id);
        replaceItem(item);
        await outbox.update(item).catch(() => undefined);
      }
      const options: RecordActionOptions = {};
      if (item.hasPhoto) {
        const photo = await outbox.photo(id);
        // The photo is gone (cleared cache): ask before sending without it.
        if (!photo) return keepFailed(item, 'fixable', 'photo-rejected');
        options.photoBase64 = photo;
      }
      if (item.note) options.note = item.note;
      if (item.location) options.location = item.location;
      try {
        const recorded = await scanService.recordAction(id, 'reported', Object.keys(options).length > 0 ? options : undefined);
        return await accept(id, recorded);
      } catch (error) {
        const { outcome, code } = classifyReportError(error);
        if (outcome === 'lost-response') {
          // A resend of a report the server already has (same owner): it was sent.
          return accept(id, { action: 'reported', actionAt: new Date().toISOString() });
        }
        if (outcome === 'signed-out') {
          // The items stay on disk, bound to their uid. Sign out once: a second refusal (another
          // send that was already running) finds the session gone (fix cycle 1, defect 4).
          await keepFailed(item, 'retry', code);
          if (uidRef.current === item.ownerUid) {
            uidRef.current = null;
            await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
          }
          return { outcome: 'retry', code, message: SCAN_ERROR_MESSAGES['not-authorized'] };
        }
        if (outcome === 'final') {
          await dropItem(id);
          const message = code ? SCAN_ERROR_MESSAGES[code] : SCAN_ERROR_MESSAGES.network;
          if (alive.current) {
            setRejections((prev) => [...prev.filter((r) => r.scanId !== id), { scanId: id, message: reportRejectedText(item.label, message) }]);
          }
          const failed: ReportSendResult = { outcome: 'final', code, message };
          recordResult(id, failed);
          return failed;
        }
        return keepFailed(item, outcome, code);
      }
    },
    [accept, dropItem, keepFailed, recordResult, replaceItem, signOut],
  );

  const send = useCallback(
    (id: string, options?: { withoutPhoto?: boolean }): Promise<ReportSendResult> => {
      const running = inflight.current.get(id);
      if (running) return running;
      const item = itemsRef.current.find((i) => i.scanId === id);
      if (!item) return Promise.reject(new Error('No such report.'));
      // Fix cycle 1, defect 4: only the signed-in owner's items, and only while mounted.
      if (!alive.current || uidRef.current === null || item.ownerUid !== uidRef.current) {
        return Promise.reject(new Error('This report belongs to another session.'));
      }
      // Fix cycle 1, defect 3: an item that turned 24 h old is deleted, not sent.
      if (partitionReportOutbox([item], { now: Date.now(), ownerUid: null }).expired.length > 0) {
        return purgeExpired().then(() => Promise.reject(new Error('This report is older than 24 hours and was deleted.')));
      }
      setSendingFlag(id, true);
      const promise = runSend(item, options?.withoutPhoto === true).finally(() => {
        inflight.current.delete(id);
        setSendingFlag(id, false);
      });
      inflight.current.set(id, promise);
      return promise;
    },
    [purgeExpired, runSend, setSendingFlag],
  );

  const enqueue = useCallback(
    async (item: ReportOutboxItem, photoBase64: string | null) => {
      await outbox.add(item, photoBase64);
      commitItems([...itemsRef.current.filter((i) => i.scanId !== item.scanId), item]);
      if (item.lastOutcome && item.lastError) {
        recordResult(item.scanId, { outcome: item.lastOutcome, code: item.lastError, message: SCAN_ERROR_MESSAGES[item.lastError] });
      }
    },
    [commitItems, recordResult],
  );

  const retryAll = useCallback(async () => {
    if (!scanner) return;
    await purgeExpired();
    const owner = uidRef.current;
    const due = itemsRef.current.filter((i) => i.lastOutcome !== 'fixable');
    // One at a time: stop when the provider unmounts or the user changes (a sign-out on the first
    // stops the rest; fix cycle 1, defect 4).
    for (const item of due) {
      if (!alive.current || owner === null || uidRef.current !== owner) break;
      await send(item.scanId).catch(() => undefined);
    }
  }, [purgeExpired, send, scanner]);

  // Back in the foreground: delete items now older than 24 h, then resend what is waiting for a connection.
  useEffect(() => {
    if (!uid) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (scanner) void retryAll();
      else void purgeExpired();
    });
    return () => sub.remove();
  }, [purgeExpired, retryAll, scanner, uid]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const dismissRejection = useCallback((id: string) => setRejections((prev) => prev.filter((r) => r.scanId !== id)), []);

  const value = useMemo<ReportOutboxValue>(
    () => ({
      available: true,
      ready,
      items,
      sending,
      results,
      notice,
      dismissNotice,
      rejections,
      dismissRejection,
      enqueue,
      send,
      retryAll,
    }),
    [ready, items, sending, results, notice, dismissNotice, rejections, dismissRejection, enqueue, send, retryAll],
  );
  return <ReportOutboxContext value={value}>{children}</ReportOutboxContext>;
}

/** The report outbox; an inert one (`available: false`) when no provider is mounted. */
export function useReportOutbox(): ReportOutboxValue {
  return use(ReportOutboxContext) ?? INERT;
}
