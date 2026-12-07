/**
 * The app's single report-photo store (scan-report-photo D3) over the platform file operations
 * (`report-photo-files.ts`, `.web.ts` on web; Jest mocks that module with `jest/fakes/report-photo-files.ts`).
 */
import { reportPhotoFiles } from '@/services/report-photo-files';
import { createReportPhotoStore, type ReportPhotoStore } from '@/utils/report-photo-store';

export const reportPhotos: ReportPhotoStore = createReportPhotoStore(reportPhotoFiles);

/** Deletes report photos left behind by a killed app. Run once at app start (before any scan). */
export function sweepReportPhotos(): void {
  reportPhotoFiles.sweep();
}
