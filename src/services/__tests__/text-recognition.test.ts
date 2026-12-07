/**
 * The native OCR service (`text-recognition.ts`) with the ExpoTextExtractor native module and expo-file-system
 * mocked: the photo is deleted after OCR whether it worked or not. Jest's global fake replaces this
 * module elsewhere, so the real one is loaded with `jest.requireActual`.
 */
type Service = typeof import('@/services/text-recognition');

const mockExtract = jest.fn<Promise<string[]>, [string]>();
const mockDelete = jest.fn();
let mockExists = true;
let mockSupported = true;
/** Simulates a development build made before the native module was added. */
let mockNativeMissing = false;
/** Set if anything loads the package's JS entry (which throws in a build without the module). */
let mockPackageLoaded = false;

jest.mock('expo-text-extractor', () => {
  mockPackageLoaded = true;
  throw new Error("Cannot find native module 'ExpoTextExtractor'");
});

jest.mock('expo', () => ({
  // Like expo-modules-core: null (no throw) when the build has no such native module.
  requireOptionalNativeModule: (name: string) =>
    mockNativeMissing || name !== 'ExpoTextExtractor'
      ? null
      : {
          get isSupported() {
            return mockSupported;
          },
          extractTextFromImage: (path: string) => mockExtract(path),
        },
}));

jest.mock('expo-file-system', () => ({
  File: class {
    mockUri: string;
    constructor(mockPath: string) {
      this.mockUri = mockPath;
    }
    get exists() {
      return mockExists;
    }
    delete() {
      mockDelete(this.mockUri);
    }
  },
}));

const PHOTO = 'file:///cache/Camera/photo-1.jpg';
/** What the native side receives (the `file://` scheme stripped, as the package wrapper does). */
const PHOTO_PATH = '/cache/Camera/photo-1.jpg';

function load(): Service {
  let service: Service | undefined;
  jest.isolateModules(() => {
    service = jest.requireActual<Service>('@/services/text-recognition');
  });
  return service!;
}

beforeEach(() => {
  mockExtract.mockReset();
  mockDelete.mockReset();
  mockExists = true;
  mockSupported = true;
  mockNativeMissing = false;
});

describe('text-recognition (native)', () => {
  it('reads the lines, then deletes the photo', async () => {
    mockExtract.mockResolvedValueOnce(['ID NO: CEB-VND-2026-0418', 'TESTVENDOR, ALPHA B.']);
    const service = load();
    expect(service.isTextRecognitionSupported()).toBe(true);
    await expect(service.readCardPhoto(PHOTO)).resolves.toEqual(['ID NO: CEB-VND-2026-0418', 'TESTVENDOR, ALPHA B.']);
    expect(mockExtract).toHaveBeenCalledWith(PHOTO_PATH);
    expect(mockDelete).toHaveBeenCalledWith(PHOTO);
  });

  it('deletes the photo when OCR fails', async () => {
    mockExtract.mockRejectedValueOnce(new Error('ocr failed'));
    await expect(load().readCardPhoto(PHOTO)).rejects.toThrow('ocr failed');
    expect(mockDelete).toHaveBeenCalledWith(PHOTO);
  });

  it('unsupported device: reports false, rejects and still deletes the photo', async () => {
    mockSupported = false;
    const service = load();
    expect(service.isTextRecognitionSupported()).toBe(false);
    await expect(service.readCardPhoto(PHOTO)).rejects.toThrow('not available');
    expect(mockExtract).not.toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalledWith(PHOTO);
  });

  it('keep: true leaves the photo for the caller, whether OCR worked or not (scan-report-photo)', async () => {
    mockExtract.mockResolvedValueOnce(['ID NO: CEB-VND-2026-0418']);
    const service = load();
    await expect(service.readCardPhoto(PHOTO, { keep: true })).resolves.toEqual(['ID NO: CEB-VND-2026-0418']);
    mockExtract.mockRejectedValueOnce(new Error('ocr failed'));
    await expect(service.readCardPhoto(PHOTO, { keep: true })).rejects.toThrow('ocr failed');
    expect(mockDelete).not.toHaveBeenCalled();
    // keep: false is the default behaviour.
    mockExtract.mockResolvedValueOnce([]);
    await service.readCardPhoto(PHOTO, { keep: false });
    expect(mockDelete).toHaveBeenCalledWith(PHOTO);
  });

  it('deletePhoto skips a missing file and never throws', () => {
    mockExists = false;
    const service = load();
    expect(() => service.deletePhoto(PHOTO)).not.toThrow();
    expect(mockDelete).not.toHaveBeenCalled();
    mockExists = true;
    mockDelete.mockImplementationOnce(() => {
      throw new Error('busy');
    });
    expect(() => service.deletePhoto(PHOTO)).not.toThrow();
  });

  it('a build without the native module reports unsupported without throwing, and never loads the package JS', async () => {
    mockNativeMissing = true;
    const service = load();
    expect(() => service.isTextRecognitionSupported()).not.toThrow();
    expect(service.isTextRecognitionSupported()).toBe(false);
    await expect(service.readCardPhoto(PHOTO)).rejects.toThrow('not available');
    expect(mockDelete).toHaveBeenCalledWith(PHOTO);
    // The package entry calls requireNativeModule (throws at load); the service must never load it.
    expect(mockPackageLoaded).toBe(false);
  });
});

describe('text-recognition (web)', () => {
  it('is never supported and rejects', async () => {
    const web = jest.requireActual<Service>('@/services/text-recognition.web');
    expect(web.isTextRecognitionSupported()).toBe(false);
    await expect(web.readCardPhoto(PHOTO)).rejects.toThrow('not available');
    expect(() => web.deletePhoto(PHOTO)).not.toThrow();
  });
});
