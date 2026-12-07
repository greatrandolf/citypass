import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { reportPhotos } from '@/services';

/**
 * The captured ID-card photo kept for `scanId` (a reportable result), or null. While mounted the
 * photo is retained; on unmount it is released and deleted after one tick (scan-report-photo D3),
 * so leaving the result screen deletes it.
 */
export function useReportPhoto(scanId: string | undefined): string | null {
  useEffect(() => {
    if (!scanId) return;
    reportPhotos.retain(scanId);
    return () => reportPhotos.release(scanId);
  }, [scanId]);
  const snapshot = useCallback(() => (scanId ? reportPhotos.get(scanId) : null), [scanId]);
  return useSyncExternalStore(reportPhotos.subscribe, snapshot, snapshot);
}
