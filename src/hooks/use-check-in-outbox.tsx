/**
 * The check-in outbox for the whole app (plan M8). Loads the items on disk once the session is
 * known, deletes items older than 24 h (with a one-time notice) and items of another user, sends
 * items with their own `clientRequestId` (one send per item at a time), and resends "Not sent yet"
 * items when the app returns to the foreground. Sending runs only for Street Sweepers users.
 *
 * Outcomes (`classifyCheckInError`): accepted → the item is deleted; retry / fixable → the item is
 * kept with its outcome (a fixable item is resent only from its check-in screen, with a new fix); final → the item is deleted at once (it can never be resent: a retake gets
 * a new ID) and, when no check-in screen is showing it, a notice is queued for the route list.
 */
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { canSweep, checkInOutboxFiles, sweeperService, type CheckInAccepted, type CheckInErrorReason } from '@/services';
import { checkInMessage, classifyCheckInError, LATE_DELIVERY_NOTE, type CheckInFailureOutcome } from '@/utils/check-in-errors';
import { createCheckInOutbox, expiredNotice, partitionOutbox, type OutboxItem, type OutboxLocation } from '@/utils/check-in-outbox';

export type SendResult =
  | { outcome: 'accepted'; result: CheckInAccepted }
  | { outcome: CheckInFailureOutcome; reason: CheckInErrorReason; message: string };

/** A final rejection of a check-in no screen was showing (shown on the route list). */
export type OutboxRejection = { id: string; routeNumber: number; message: string };

export type CheckInOutboxValue = {
  /** The items on disk were loaded (and purged). */
  ready: boolean;
  /** The signed-in user's unsent items, oldest first. */
  items: OutboxItem[];
  /** IDs being sent right now. */
  sending: ReadonlySet<string>;
  /** The last result per item ID (kept after an accepted item is deleted). */
  results: Readonly<Record<string, SendResult>>;
  /** "N unsent check-ins older than 24 hours were deleted." (once per app start). */
  notice: string | null;
  dismissNotice(): void;
  rejections: OutboxRejection[];
  dismissRejection(id: string): void;
  /** Saves a capture before its first send. Rejects when it cannot be written. */
  add(item: OutboxItem, photoBase64: string): Promise<void>;
  /** Sends one item (joins the send already running for it). */
  send(id: string): Promise<SendResult>;
  /** A new fix for a kept item (same ID, photo and rating). */
  updateLocation(id: string, location: OutboxLocation): Promise<void>;
  /** Deletes an item and its files. */
  discard(id: string): Promise<void>;
  /** The kept photo of an item (base64 JPEG), or null. */
  photo(id: string): Promise<string | null>;
  /** Resends every item waiting for a connection. Items that need a new location are skipped: the same fix would be rejected again. */
  retryAll(): Promise<void>;
  /** Marks an item as shown by a check-in screen (its final rejection is not queued as a notice). */
  claim(id: string): () => void;
};

const outbox = createCheckInOutbox(checkInOutboxFiles);

const notReady = (): Promise<never> => Promise.reject(new Error('Check-ins are not available.'));

/** Used when no provider is mounted (e.g. component tests of vendor screens). */
const INERT: CheckInOutboxValue = {
  ready: false,
  items: [],
  sending: new Set(),
  results: {},
  notice: null,
  dismissNotice: () => undefined,
  rejections: [],
  dismissRejection: () => undefined,
  add: notReady,
  send: notReady,
  updateLocation: notReady,
  discard: async () => undefined,
  photo: async () => null,
  retryAll: async () => undefined,
  claim: () => () => undefined,
};

const OutboxContext = createContext<CheckInOutboxValue | null>(null);

/** The expired-item notice is shown once per app start, even if the provider remounts. */
let expiredNoticeShown = false;

/** Test helper: a fresh "app start". */
export function resetOutboxSession(): void {
  expiredNoticeShown = false;
}

export function CheckInOutboxProvider({ children }: { children: ReactNode }) {
  const { status, session } = useAuth();
  const uid = status === 'signed-in' ? (session?.user.id ?? null) : null;
  const sweeper = status === 'signed-in' && canSweep(session?.user.roles);

  const [items, setItems] = useState<OutboxItem[]>([]);
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<Record<string, SendResult>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [rejections, setRejections] = useState<OutboxRejection[]>([]);

  const itemsRef = useRef<OutboxItem[]>([]);
  const inflight = useRef(new Map<string, Promise<SendResult>>());
  const claims = useRef(new Map<string, number>());
  const alive = useRef(true);

  const commitItems = useCallback((next: OutboxItem[]) => {
    itemsRef.current = next;
    if (alive.current) setItems(next);
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Load once the session is known, and again when the user changes: purge expired and foreign items.
  useEffect(() => {
    if (status === 'restoring') return;
    let cancelled = false;
    (async () => {
      const loaded = await outbox.load();
      const { keep, expired, foreign } = partitionOutbox(loaded, { now: Date.now(), ownerUid: uid });
      for (const item of [...expired, ...foreign]) await outbox.remove(item.clientRequestId);
      if (cancelled) return;
      if (expired.length > 0 && !expiredNoticeShown) {
        expiredNoticeShown = true;
        setNotice(expiredNotice(expired.length));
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

  const recordResult = useCallback((id: string, result: SendResult) => {
    if (alive.current) setResults((prev) => ({ ...prev, [id]: result }));
  }, []);

  const replaceItem = useCallback(
    (next: OutboxItem) => commitItems(itemsRef.current.map((i) => (i.clientRequestId === next.clientRequestId ? next : i))),
    [commitItems],
  );

  const dropItem = useCallback(
    async (id: string) => {
      commitItems(itemsRef.current.filter((i) => i.clientRequestId !== id));
      await outbox.remove(id);
    },
    [commitItems],
  );

  const runSend = useCallback(
    async (item: OutboxItem): Promise<SendResult> => {
      const id = item.clientRequestId;
      const photo = await outbox.photo(id);
      if (!photo) {
        // The photo is gone (cleared storage): nothing can be resent.
        await dropItem(id);
        const missing: SendResult = { outcome: 'final', reason: 'photo-invalid', message: checkInMessage('photo-invalid', item.routeNumber) };
        recordResult(id, missing);
        return missing;
      }
      try {
        const result = await sweeperService.submitCheckIn({
          clientRequestId: id,
          routeId: item.routeId,
          location: item.location,
          photoBase64: photo,
          capturedAt: item.capturedAt,
          rating: item.rating,
        });
        await dropItem(id);
        const accepted: SendResult = { outcome: 'accepted', result };
        recordResult(id, accepted);
        return accepted;
      } catch (error) {
        const { outcome, reason } = classifyCheckInError(error);
        let message = checkInMessage(reason, item.routeNumber);
        // Captured earlier and kept as "Not sent yet": the shift may have ended meanwhile (plan Q1).
        if (reason === 'no-active-shift' && item.lastOutcome === 'retry') message = `${message} ${LATE_DELIVERY_NOTE}`;
        const failed: SendResult = { outcome, reason, message };
        if (outcome === 'final') {
          await dropItem(id);
          if (!claims.current.has(id) && alive.current) {
            setRejections((prev) => [...prev.filter((r) => r.id !== id), { id, routeNumber: item.routeNumber, message }]);
          }
        } else {
          const kept: OutboxItem = { ...item, attempts: item.attempts + 1, lastOutcome: outcome, lastReason: reason };
          replaceItem(kept);
          await outbox.update(kept).catch(() => undefined);
        }
        recordResult(id, failed);
        return failed;
      }
    },
    [dropItem, recordResult, replaceItem],
  );

  const send = useCallback(
    (id: string): Promise<SendResult> => {
      const running = inflight.current.get(id);
      if (running) return running;
      const item = itemsRef.current.find((i) => i.clientRequestId === id);
      if (!item) return Promise.reject(new Error('No such check-in.'));
      setSendingFlag(id, true);
      const promise = runSend(item).finally(() => {
        inflight.current.delete(id);
        setSendingFlag(id, false);
      });
      inflight.current.set(id, promise);
      return promise;
    },
    [runSend, setSendingFlag],
  );

  const add = useCallback(
    async (item: OutboxItem, photoBase64: string) => {
      await outbox.add(item, photoBase64);
      commitItems([...itemsRef.current.filter((i) => i.clientRequestId !== item.clientRequestId), item]);
    },
    [commitItems],
  );

  const updateLocation = useCallback(
    async (id: string, location: OutboxLocation) => {
      const item = itemsRef.current.find((i) => i.clientRequestId === id);
      if (!item) throw new Error('No such check-in.');
      const next = { ...item, location: { ...location } };
      await outbox.update(next);
      replaceItem(next);
    },
    [replaceItem],
  );

  const discard = useCallback((id: string) => dropItem(id), [dropItem]);

  const photo = useCallback((id: string) => outbox.photo(id), []);

  const retryAll = useCallback(
    async () => {
      if (!sweeper) return;
      const due = itemsRef.current.filter((i) => i.lastOutcome !== 'fixable');
      await Promise.all(due.map((i) => send(i.clientRequestId).catch(() => undefined)));
    },
    [send, sweeper],
  );

  const claim = useCallback((id: string) => {
    claims.current.set(id, (claims.current.get(id) ?? 0) + 1);
    return () => {
      const n = (claims.current.get(id) ?? 1) - 1;
      if (n <= 0) claims.current.delete(id);
      else claims.current.set(id, n);
    };
  }, []);

  // Back in the foreground: resend what is waiting for a connection.
  useEffect(() => {
    if (!sweeper) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void retryAll();
    });
    return () => sub.remove();
  }, [retryAll, sweeper]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const dismissRejection = useCallback((id: string) => setRejections((prev) => prev.filter((r) => r.id !== id)), []);

  const value = useMemo<CheckInOutboxValue>(
    () => ({
      ready,
      items,
      sending,
      results,
      notice,
      dismissNotice,
      rejections,
      dismissRejection,
      add,
      send,
      updateLocation,
      discard,
      photo,
      retryAll,
      claim,
    }),
    [ready, items, sending, results, notice, dismissNotice, rejections, dismissRejection, add, send, updateLocation, discard, photo, retryAll, claim],
  );
  return <OutboxContext value={value}>{children}</OutboxContext>;
}

/** The outbox; an inert empty one when no provider is mounted. */
export function useCheckInOutbox(): CheckInOutboxValue {
  return use(OutboxContext) ?? INERT;
}
