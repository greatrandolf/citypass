/**
 * Native file operations for the kept report photo (`report-photo-files.ts`, scan-report-photo D3)
 * with expo-file-system mocked. Jest's global fake replaces this module elsewhere, so the real one
 * is loaded with `jest.requireActual`.
 */
type Files = typeof import('@/services/report-photo-files');

const mockLog: string[] = [];
let mockExists = true;
let mockThrowOnDelete = false;

jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockExists;
    }
    delete() {
      if (mockThrowOnDelete) throw new Error('busy');
      mockLog.push(`delete ${this.uri}`);
    }
    moveSync(to: { uri: string }, options: object) {
      mockLog.push(`move ${this.uri} -> ${to.uri} ${JSON.stringify(options)}`);
      this.uri = to.uri;
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockExists;
    }
    create(options: object) {
      mockLog.push(`mkdir ${this.uri} ${JSON.stringify(options)}`);
    }
    delete() {
      if (mockThrowOnDelete) throw new Error('busy');
      mockLog.push(`rmdir ${this.uri}`);
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' } } };
});

const load = () => jest.requireActual<Files>('@/services/report-photo-files').reportPhotoFiles;

beforeEach(() => {
  mockLog.length = 0;
  mockExists = true;
  mockThrowOnDelete = false;
});

it('adopt moves the camera file into cache/report-photos/{scanId}.jpg', () => {
  expect(load().adopt('file:///cache/Camera/p1.jpg', 'scan_1')).toBe('file:///cache/report-photos/scan_1.jpg');
  expect(mockLog).toEqual([
    'mkdir file:///cache/report-photos {"idempotent":true,"intermediates":true}',
    'move file:///cache/Camera/p1.jpg -> file:///cache/report-photos/scan_1.jpg {"overwrite":true}',
  ]);
});

it('remove deletes an existing file, skips a missing one and never throws', () => {
  const files = load();
  files.remove('file:///a.jpg');
  mockExists = false;
  files.remove('file:///b.jpg');
  mockExists = true;
  mockThrowOnDelete = true;
  expect(() => files.remove('file:///c.jpg')).not.toThrow();
  expect(mockLog).toEqual(['delete file:///a.jpg']);
});

// Fix cycle 1, D6: also the image-manipulator output folder (`<cache>/ImageManipulator`, used only
// for the report resize), so a resized photo left by a killed app never survives a relaunch.
it('sweep deletes the report-photos folder and the resize temp folder, and never throws', () => {
  const files = load();
  files.sweep();
  expect(mockLog).toEqual(['rmdir file:///cache/report-photos', 'rmdir file:///cache/ImageManipulator']);
  mockLog.length = 0;
  mockThrowOnDelete = true;
  expect(() => files.sweep()).not.toThrow();
  mockThrowOnDelete = false;
  mockExists = false;
  files.sweep();
  expect(mockLog).toEqual([]);
  mockThrowOnDelete = true;
  expect(() => files.sweep()).not.toThrow();
});

it('web keeps no files', () => {
  const web = jest.requireActual<Files>('@/services/report-photo-files.web').reportPhotoFiles;
  expect(web.adopt('blob:x', 's1')).toBe('blob:x');
  expect(() => web.remove('blob:x')).not.toThrow();
  expect(() => web.sweep()).not.toThrow();
});
