/**
 * File operations for the kept report photo (scan-report-photo D3): the camera's cache file is
 * moved into `Paths.cache/report-photos/{scanId}.jpg`, deleted best-effort, and the whole folder (plus
 * the resize temp folder) is swept at app start so a photo left behind when the app was killed never survives a relaunch.
 * Web: `report-photo-files.web.ts` (no files). Jest: `jest/fakes/report-photo-files.ts`.
 */
import { Directory, File, Paths } from 'expo-file-system';

import type { ReportPhotoFiles } from '@/utils/report-photo-store';

const DIR_NAME = 'report-photos';
/**
 * Where `expo-image-manipulator` writes `saveAsync` output: `<cache>/ImageManipulator` on Android
 * (`FileUtils.generateRandomOutputPath`) and iOS (`ImageManipulatorUtils.swift`). The app uses the
 * manipulator only for the report resize (`firebase/report-jpeg.ts`), so the folder is swept too.
 */
const MANIPULATOR_DIR_NAME = 'ImageManipulator';

function reportDir(): Directory {
  return new Directory(Paths.cache, DIR_NAME);
}

/** Deletes the file at `uri`. Never throws (a missing file is already gone). */
function remove(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Best effort: the file is in the cache directory, which the OS may clear anyway.
  }
}

/** Moves the photo into the report-photo folder (overwriting an older photo of the same scan). Throws when it cannot. */
function adopt(uri: string, scanId: string): string {
  const dir = reportDir();
  dir.create({ idempotent: true, intermediates: true });
  const file = new File(uri);
  file.moveSync(new File(dir, `${scanId.replace(/[^A-Za-z0-9_-]/g, '_')}.jpg`), { overwrite: true });
  return file.uri;
}

function deleteDir(dir: Directory): void {
  try {
    if (dir.exists) dir.delete();
  } catch {
    // Best effort.
  }
}

/** Deletes every kept report photo and any resize temp file (app start). Never throws. */
function sweep(): void {
  deleteDir(reportDir());
  deleteDir(new Directory(Paths.cache, MANIPULATOR_DIR_NAME));
}

export const reportPhotoFiles: ReportPhotoFiles & { sweep(): void } = { adopt, remove, sweep };
