import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { reportPhotos, type RecordedAction, type ScanResult } from '@/services';
import { addScan, markRecorded } from '@/utils/scan-history';

export type ScanHistoryValue = {
  /** This session's results, newest first (at most 50). In memory only. */
  results: readonly ScanResult[];
  add: (result: ScanResult) => void;
  get: (scanId: string) => ScanResult | undefined;
  markRecorded: (scanId: string, recorded: RecordedAction) => void;
};

const ScanHistoryContext = createContext<ScanHistoryValue | null>(null);

/** Mount inside `AuthProvider`: the history is cleared on sign-out and when the user changes. */
export function ScanHistoryProvider({ children }: { children: ReactNode }) {
  const { status, session } = useAuth();
  const [results, setResults] = useState<readonly ScanResult[]>([]);
  const owner = status === 'signed-in' ? (session?.user.id ?? null) : null;
  const [prevOwner, setPrevOwner] = useState(owner);

  // Signed out, or another user signed in (another tab): drop the list during render, so no frame
  // ever shows someone else's checks (React's "adjust state when a prop changes" pattern).
  if (owner !== prevOwner) {
    setPrevOwner(owner);
    setResults([]);
  }

  // A kept report photo belongs to this user's session: delete it on sign-out or a user change.
  useEffect(() => () => reportPhotos.clear(), [owner]);

  const add = useCallback((result: ScanResult) => setResults((list) => addScan(list, result)), []);
  const record = useCallback(
    (scanId: string, recorded: RecordedAction) => setResults((list) => markRecorded(list, scanId, recorded)),
    [],
  );
  const get = useCallback((scanId: string) => results.find((r) => r.scanId === scanId), [results]);

  const value = useMemo<ScanHistoryValue>(
    () => ({ results, add, get, markRecorded: record }),
    [results, add, get, record],
  );
  return <ScanHistoryContext value={value}>{children}</ScanHistoryContext>;
}

export function useScanHistory(): ScanHistoryValue {
  const ctx = use(ScanHistoryContext);
  if (!ctx) throw new Error('useScanHistory must be used inside <ScanHistoryProvider>.');
  return ctx;
}
