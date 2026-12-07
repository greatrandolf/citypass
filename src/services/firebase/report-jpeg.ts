/**
 * Shrinks the captured ID-card photo before it is sent with a report (scan-report-photo,
 * Amendment A1): long edge at most `REPORT_PHOTO_MAX_EDGE` px, re-encoded as JPEG at
 * `REPORT_PHOTO_QUALITY`, returned as base64 for the `recordScanAction` call (about 200–500 KB).
 *
 * `expo-image-manipulator` (SDK 58 contextual API: `ImageManipulator.manipulate(uri, loadOptions)`
 * → `resize` → `renderAsync()` → `ImageRef.saveAsync({ base64, compress, format })`) is looked up
 * with `requireOptionalNativeModule`, the same pattern as `text-recognition.ts`: a development build
 * made before the module was added rejects here (the report screen then offers "Report without
 * photo") instead of crashing at import time. Web: `report-jpeg.web.ts`.
 */
import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import type { ImageManipulatorContext, ImageRef, SaveFormat } from 'expo-image-manipulator';

/** Longest edge of the photo sent with a report. */
export const REPORT_PHOTO_MAX_EDGE = 1600;
/** JPEG quality (0..1) of the photo sent with a report. */
export const REPORT_PHOTO_QUALITY = 0.7;
/** The server's cap on the decoded photo (`REPORT_PHOTO_MAX_BYTES` in the backend config). */
export const REPORT_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

export type PreparedReportJpeg = {
  /** The JPEG bytes, base64 (standard alphabet, padded). */
  base64: string;
  /**
   * Deletes the resized temp file. Never throws. `prepareReportJpeg` already deleted it before
   * returning (the bytes are in `base64`); this repeat is a no-op kept for callers.
   */
  cleanup(): void;
};

/** The parts of the native `ExpoImageManipulator` module used here (see its `ImageManipulator.types.d.ts`). */
type ManipulatorModule = {
  manipulate(source: string, options?: { maxWidth?: number; maxHeight?: number }): ImageManipulatorContext;
};

/** Decoded size of padded base64 text. */
export function base64ByteLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
}

/** The resize that brings the long edge down to `max`, or null when it already fits. */
export function fitLongEdge(width: number, height: number, max: number = REPORT_PHOTO_MAX_EDGE): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

function deleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Best effort: the file is in the cache directory, which the OS may clear anyway.
  }
}

function releaseQuietly(object: { release(): void } | null | undefined): void {
  try {
    object?.release();
  } catch {
    // Already released.
  }
}

/** Resizes and re-encodes the photo at `uri` (which is left untouched). Rejects when it cannot. */
export async function prepareReportJpeg(uri: string): Promise<PreparedReportJpeg> {
  const manipulator = requireOptionalNativeModule<ManipulatorModule>('ExpoImageManipulator');
  if (!manipulator) throw new Error('Image resizing is not available in this build.');
  // Decoding at most 2× the target keeps peak memory low for 12 MP photos; the exact resize follows.
  const context = manipulator.manipulate(uri, { maxWidth: REPORT_PHOTO_MAX_EDGE * 2, maxHeight: REPORT_PHOTO_MAX_EDGE * 2 });
  let image: ImageRef | null = null;
  try {
    image = await context.renderAsync();
    const resize = fitLongEdge(image.width, image.height);
    if (resize) {
      releaseQuietly(image);
      image = await context.resize(resize).renderAsync();
    }
    // `SaveFormat` is a runtime enum in the package entry, which loads the native module eagerly.
    const saved = await image.saveAsync({ base64: true, compress: REPORT_PHOTO_QUALITY, format: 'jpeg' as SaveFormat });
    const cleanup = () => deleteFile(saved.uri);
    // The bytes are in memory: delete the file now, so it never outlives this call (a killed app
    // leaves it only in `<cache>/ImageManipulator`, which `report-photo-files.ts` sweeps at start).
    cleanup();
    if (!saved.base64 || base64ByteLength(saved.base64) > REPORT_PHOTO_MAX_BYTES) {
      throw new Error('The resized photo is empty or too large.');
    }
    return { base64: saved.base64, cleanup };
  } finally {
    releaseQuietly(image);
    releaseQuietly(context);
  }
}
