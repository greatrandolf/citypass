/**
 * TEST-ONLY fake of `@/services/text-recognition` (on-device OCR). Unsupported by default, like
 * web, so the typed printed-ID step is the default in tests; card-capture tests switch it on and
 * queue synthetic OCR lines.
 */
type Read = string[] | Error;

let supported = false;
const queue: Read[] = [];

export const textRecognitionControl = {
  setSupported(next: boolean) {
    supported = next;
  },
  /** The next `readCardPhoto` resolves with `lines` (or rejects with an Error). */
  queueRead(next: Read) {
    queue.push(next);
  },
  reset() {
    supported = false;
    queue.length = 0;
    textRecognitionModule.readCardPhoto.mockClear();
    textRecognitionModule.deletePhoto.mockClear();
  },
};

export const textRecognitionModule = {
  __esModule: true,
  isTextRecognitionSupported: () => supported,
  deletePhoto: jest.fn((_uri: string) => undefined),
  readCardPhoto: jest.fn(async (uri: string, options: { keep?: boolean } = {}): Promise<string[]> => {
    const next = queue.shift() ?? [];
    // Same contract as the real service: the photo is deleted whether OCR worked or not, unless kept.
    if (!options.keep) textRecognitionModule.deletePhoto(uri);
    if (next instanceof Error) throw next;
    return next;
  }),
};
