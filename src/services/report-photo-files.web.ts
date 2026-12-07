/** Web: photos are never written to disk (no on-device OCR or card photo), so there is nothing to move or delete. */
import type { ReportPhotoFiles } from '@/utils/report-photo-store';

export const reportPhotoFiles: ReportPhotoFiles & { sweep(): void } = {
  adopt: (uri) => uri,
  remove: () => undefined,
  sweep: () => undefined,
};
