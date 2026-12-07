/**
 * TEST-ONLY fake of `@/services/report-photo-files`: no disk access. Records every adopt / remove /
 * sweep so tests can check that each captured photo is either kept for a report or deleted.
 */
export const reportPhotoFilesControl = {
  adopted: [] as [uri: string, scanId: string][],
  removed: [] as string[],
  sweeps: 0,
  reset() {
    reportPhotoFilesControl.adopted.length = 0;
    reportPhotoFilesControl.removed.length = 0;
    reportPhotoFilesControl.sweeps = 0;
  },
};

/** Where the fake moves a kept photo. */
export const keptPhotoUri = (scanId: string) => `file:///cache/report-photos/${scanId}.jpg`;

export const reportPhotoFilesModule = {
  __esModule: true,
  reportPhotoFiles: {
    adopt(uri: string, scanId: string): string {
      reportPhotoFilesControl.adopted.push([uri, scanId]);
      return keptPhotoUri(scanId);
    },
    remove(uri: string): void {
      reportPhotoFilesControl.removed.push(uri);
    },
    sweep(): void {
      reportPhotoFilesControl.sweeps += 1;
    },
  },
};
