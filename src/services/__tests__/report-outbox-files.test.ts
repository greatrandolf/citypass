/**
 * Fix cycle 1, defect 5: the native report outbox folder lists its photos (`.jpg`) with their last
 * write time, so the outbox can delete left-behind or old photos. expo-file-system is mocked; Jest's
 * global fake replaces this module elsewhere, so the real one is loaded with `jest.requireActual`.
 */
type Files = typeof import('@/services/report-outbox-files');

let mockEntries: { name: string; lastModified: number | null; dir?: boolean }[] = [];
let mockDirExists = true;

jest.mock('expo-file-system', () => {
  class File {
    name: string;
    lastModified: number | null;
    constructor(name: string, lastModified: number | null) {
      this.name = name;
      this.lastModified = lastModified;
    }
  }
  class Directory {
    name: string;
    constructor(...parts: unknown[]) {
      this.name = String(parts[parts.length - 1]);
    }
    get exists() {
      return mockDirExists;
    }
    list() {
      return mockEntries.map((e) => (e.dir ? new Directory(e.name) : new File(e.name, e.lastModified)));
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' } } };
});

const load = () => jest.requireActual<Files>('@/services/report-outbox-files').reportOutboxFiles;

beforeEach(() => {
  mockDirExists = true;
  mockEntries = [];
});

it('listPhotos: every .jpg with a safe name and its last write time; nothing when the folder is missing', async () => {
  mockEntries = [
    { name: 'scanA.jpg', lastModified: 1000 },
    { name: 'scanA.json', lastModified: 1000 },
    { name: 'orphan_1.jpg', lastModified: null },
    { name: 'bad name.jpg', lastModified: 5 },
    { name: 'sub.jpg', lastModified: null, dir: true },
  ];
  expect(await load().listPhotos()).toEqual([
    { id: 'scanA', modifiedAt: 1000 },
    { id: 'orphan_1', modifiedAt: null },
  ]);
  mockDirExists = false;
  expect(await load().listPhotos()).toEqual([]);
});
