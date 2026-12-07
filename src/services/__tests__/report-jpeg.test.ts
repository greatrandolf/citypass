/**
 * The report-photo resize (`firebase/report-jpeg.ts`, scan-report-photo Amendment A1) with the
 * ExpoImageManipulator native module and expo-file-system mocked. Synthetic sizes and bytes only.
 */
type Service = typeof import('@/services/firebase/report-jpeg');

type FakeImage = { width: number; height: number; saveAsync: jest.Mock; release: jest.Mock };

const mockDelete = jest.fn();
let mockNativeMissing = false;
const mockManipulate = jest.fn();
let mockPackageLoaded = false;

jest.mock('expo-image-manipulator', () => {
  mockPackageLoaded = true;
  throw new Error("Cannot find native module 'ExpoImageManipulator'");
});

jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    mockNativeMissing || name !== 'ExpoImageManipulator' ? null : { manipulate: mockManipulate },
}));

jest.mock('expo-file-system', () => ({
  File: class {
    mockUri: string;
    constructor(uri: string) {
      this.mockUri = uri;
    }
    get exists() {
      return true;
    }
    delete() {
      mockDelete(this.mockUri);
    }
  },
}));

function image(width: number, height: number, base64: string | undefined = '/9j/AAAA'): FakeImage {
  return {
    width,
    height,
    saveAsync: jest.fn(async () => ({ uri: 'file:///cache/ImageManipulator/out.jpg', width, height, base64 })),
    release: jest.fn(),
  };
}

/** A context whose first render is `first` and whose render after `resize` is `resized`. */
function context(first: FakeImage, resized?: FakeImage) {
  const ctx = {
    renderAsync: jest.fn(async () => first),
    resize: jest.fn(() => ({ renderAsync: async () => resized ?? first })),
    release: jest.fn(),
  };
  mockManipulate.mockReturnValueOnce(ctx);
  return ctx;
}

function load(): Service {
  return jest.requireActual<Service>('@/services/firebase/report-jpeg');
}

beforeEach(() => {
  mockDelete.mockReset();
  mockManipulate.mockReset();
  mockNativeMissing = false;
});

describe('helpers', () => {
  it('fitLongEdge resizes only the long edge, only when over the limit', () => {
    const { fitLongEdge } = load();
    expect(fitLongEdge(4000, 3000)).toEqual({ width: 1600 });
    expect(fitLongEdge(3000, 4000)).toEqual({ height: 1600 });
    expect(fitLongEdge(1600, 1200)).toBeNull();
  });

  it('base64ByteLength counts the decoded bytes', () => {
    const { base64ByteLength } = load();
    expect(base64ByteLength('AAAA')).toBe(3);
    expect(base64ByteLength('AAA=')).toBe(2);
    expect(base64ByteLength('AA==')).toBe(1);
  });
});

describe('prepareReportJpeg', () => {
  it('decodes at most 2× the target, resizes the long edge to 1600, saves JPEG 0.7 base64, deletes the temp file before returning', async () => {
    const big = image(3200, 2400);
    const small = image(1600, 1200);
    const ctx = context(big, small);
    const prepared = await load().prepareReportJpeg('file:///cache/report-photos/s1.jpg');
    expect(mockManipulate).toHaveBeenCalledWith('file:///cache/report-photos/s1.jpg', { maxWidth: 3200, maxHeight: 3200 });
    expect(ctx.resize).toHaveBeenCalledWith({ width: 1600 });
    expect(small.saveAsync).toHaveBeenCalledWith({ base64: true, compress: 0.7, format: 'jpeg' });
    expect(prepared.base64).toBe('/9j/AAAA');
    expect(big.release).toHaveBeenCalled();
    expect(small.release).toHaveBeenCalled();
    expect(ctx.release).toHaveBeenCalled();
    // Fix cycle 1, D6: the bytes are in memory, so the resized file is gone before the network call.
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/ImageManipulator/out.jpg');
    expect(() => prepared.cleanup()).not.toThrow();
    // Never loads the package JS entry (it requires the native module at load time).
    expect(mockPackageLoaded).toBe(false);
  });

  it('a failed save after render deletes nothing it did not write and still releases the image', async () => {
    const img = image(1200, 900);
    img.saveAsync.mockRejectedValueOnce(new Error('disk full'));
    const ctx = context(img);
    await expect(load().prepareReportJpeg('file:///p.jpg')).rejects.toThrow('disk full');
    expect(mockDelete).not.toHaveBeenCalled();
    expect(img.release).toHaveBeenCalled();
    expect(ctx.release).toHaveBeenCalled();
  });

  it('a small photo is not resized', async () => {
    const ctx = context(image(1200, 900));
    await load().prepareReportJpeg('file:///p.jpg');
    expect(ctx.resize).not.toHaveBeenCalled();
  });

  it('rejects without the native module (older build)', async () => {
    mockNativeMissing = true;
    await expect(load().prepareReportJpeg('file:///p.jpg')).rejects.toThrow('not available');
  });

  it('rejects an oversize or empty result and deletes its temp file', async () => {
    context(image(1000, 800, 'A'.repeat(((2 * 1024 * 1024) / 3 + 2) * 4)));
    await expect(load().prepareReportJpeg('file:///p.jpg')).rejects.toThrow('too large');
    expect(mockDelete).toHaveBeenCalledTimes(1);
    context(image(1000, 800, ''));
    await expect(load().prepareReportJpeg('file:///p.jpg')).rejects.toThrow();
    expect(mockDelete).toHaveBeenCalledTimes(2);
  });

  it('web always rejects', async () => {
    const web = jest.requireActual<Service>('@/services/firebase/report-jpeg.web');
    await expect(web.prepareReportJpeg('file:///p.jpg')).rejects.toThrow('web');
  });
});
