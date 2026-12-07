import { useEffect, useState } from 'react';

/** Status clock tick (plan M4): statuses are recomputed without refetching. */
export const NOW_TICK_MS = 30_000;

/** The current time (ms), updated every `intervalMs` while mounted. */
export function useNow(intervalMs: number = NOW_TICK_MS): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
