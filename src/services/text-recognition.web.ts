/** Web: no on-device OCR (`expo-text-extractor` is native only). The scanner uses the typed printed ID. */

export function isTextRecognitionSupported(): boolean {
  return false;
}

export function deletePhoto(_uri: string): void {
  // Nothing is written to disk on web.
}

export type ReadCardPhotoOptions = { keep?: boolean };

export async function readCardPhoto(_uri: string, _options: ReadCardPhotoOptions = {}): Promise<string[]> {
  throw new Error('Text recognition is not available on the web.');
}
