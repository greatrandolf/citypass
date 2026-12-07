import type { RecordedAction, ScanResult } from '@/services/scans';

/** Results kept in memory for the session. */
export const MAX_HISTORY = 50;

/** Newest first, at most `max`; a result with the same scanId replaces the old entry. */
export function addScan(list: readonly ScanResult[], result: ScanResult, max: number = MAX_HISTORY): ScanResult[] {
  return [result, ...list.filter((r) => r.scanId !== result.scanId)].slice(0, max);
}

export function markRecorded(list: readonly ScanResult[], scanId: string, recorded: RecordedAction): ScanResult[] {
  return list.map((r) => (r.scanId === scanId ? { ...r, recorded } : r));
}
