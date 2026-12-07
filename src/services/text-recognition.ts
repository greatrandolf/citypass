/**
 * On-device text recognition for the printed ID card (`expo-text-extractor`: ML Kit on Android,
 * Apple Vision on iOS). The photo is deleted right after OCR, whether OCR succeeded or not, unless
 * the caller keeps it (`keep: true`, scan-report-photo: the report-photo store then owns it and
 * deletes it; it leaves the device only when the inspector taps Report). Web: `text-recognition.web.ts` (unsupported). Jest replaces this module
 * with `jest/fakes/text-recognition.ts`; screens import it only through `@/services`.
 */
import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';

/** Native side of `expo-text-extractor` (its JS wrapper only forwards to these). */
type TextExtractorModule = { isSupported: boolean; extractTextFromImage(path: string): Promise<string[]> };

let extractor: TextExtractorModule | null | undefined;

/**
 * Looks up the `ExpoTextExtractor` native module on first use. `requireOptionalNativeModule`
 * returns null (no throw, no dev error overlay) in a development build made before the module was
 * added; the scanner then falls back to typing the printed ID. The package's own JS entry is not
 * imported because it calls `requireNativeModule`, which throws at load time.
 */
function loadExtractor(): TextExtractorModule | null {
  if (extractor === undefined) {
    try {
      extractor = requireOptionalNativeModule<TextExtractorModule>('ExpoTextExtractor');
    } catch {
      extractor = null;
    }
  }
  return extractor;
}

/** Whether on-device OCR is available (false on web and on builds without the native module). */
export function isTextRecognitionSupported(): boolean {
  try {
    return loadExtractor()?.isSupported === true;
  } catch {
    return false;
  }
}

/** Deletes a captured photo. Never throws (a missing file is already gone). */
export function deletePhoto(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Best effort: the camera wrote it to the cache directory, which the OS may clear anyway.
  }
}

export type ReadCardPhotoOptions = {
  /** Keep the photo after OCR: the caller owns it and must delete it. Default false (deleted). */
  keep?: boolean;
};

/** Reads the text lines in the photo at `uri`, then deletes the photo (unless `keep`). Rejects when OCR fails. */
export async function readCardPhoto(uri: string, options: ReadCardPhotoOptions = {}): Promise<string[]> {
  try {
    const ocr = loadExtractor();
    if (!ocr?.isSupported) throw new Error('Text recognition is not available on this device.');
    // Same as the package's wrapper: the native side takes a plain file path.
    return await ocr.extractTextFromImage(uri.replace('file://', ''));
  } finally {
    if (!options.keep) deletePhoto(uri);
  }
}
