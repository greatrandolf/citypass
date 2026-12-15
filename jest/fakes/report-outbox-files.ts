/**
 * TEST-ONLY fake of `@/services/report-outbox-files`: an in-memory folder that survives remounts
 * within a test (a simulated app restart), reset before every test. Records every write and removal
 * by file name (`{scanId}.json`, `{scanId}.jpg`).
 */
import type { ReportOutboxFiles } from '@/utils/report-outbox';

const files = new Map<string, string>();
/** Last write time per `.jpg` (ms). */
const mtimes = new Map<string, number>();

export const reportOutboxFilesControl = {
  written: [] as string[],
  removed: [] as string[],
  /** Next `write` rejects (e.g. a full disk). */
  failNextWrite: false,
  /** The stored file names, sorted. */
  names: () => [...files.keys()].sort(),
  /** The parsed `.json` of an item, or null. */
  meta: (id: string): Record<string, unknown> | null => {
    const text = files.get(`${id}.json`);
    return text ? (JSON.parse(text) as Record<string, unknown>) : null;
  },
  /** The stored photo (base64) of an item, or null. */
  photo: (id: string): string | null => files.get(`${id}.jpg`) ?? null,
  /** Puts an item on "disk" directly (as if left by an earlier app run). */
  seed(id: string, meta: object, photoBase64: string | null = '/9j/seed') {
    if (photoBase64 !== null) {
      files.set(`${id}.jpg`, photoBase64);
      mtimes.set(`${id}.jpg`, Date.now());
    }
    files.set(`${id}.json`, JSON.stringify(meta));
  },
  /** Puts a photo on "disk" with no item (e.g. the app stopped before writing the `.json`). */
  seedPhoto(id: string, photoBase64: string, modifiedAt: number = Date.now()) {
    files.set(`${id}.jpg`, photoBase64);
    mtimes.set(`${id}.jpg`, modifiedAt);
  },
  reset() {
    files.clear();
    mtimes.clear();
    reportOutboxFilesControl.written.length = 0;
    reportOutboxFilesControl.removed.length = 0;
    reportOutboxFilesControl.failNextWrite = false;
  },
};

const reportOutboxFiles: ReportOutboxFiles = {
  async list() {
    return [...files.keys()].filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5));
  },
  async listPhotos() {
    return [...files.keys()].filter((n) => n.endsWith('.jpg')).map((n) => ({ id: n.slice(0, -4), modifiedAt: mtimes.get(n) ?? null }));
  },
  async readMeta(id) {
    return files.get(`${id}.json`) ?? null;
  },
  async readPhoto(id) {
    return files.get(`${id}.jpg`) ?? null;
  },
  async write(id, meta, photoBase64) {
    if (reportOutboxFilesControl.failNextWrite) {
      reportOutboxFilesControl.failNextWrite = false;
      throw new Error('disk full');
    }
    if (photoBase64 !== null) {
      files.set(`${id}.jpg`, photoBase64);
      mtimes.set(`${id}.jpg`, Date.now());
      reportOutboxFilesControl.written.push(`${id}.jpg`);
    }
    files.set(`${id}.json`, meta);
    reportOutboxFilesControl.written.push(`${id}.json`);
  },
  async writeMeta(id, meta) {
    files.set(`${id}.json`, meta);
    reportOutboxFilesControl.written.push(`${id}.json`);
  },
  async removePhoto(id) {
    if (files.delete(`${id}.jpg`)) reportOutboxFilesControl.removed.push(`${id}.jpg`);
  },
  async remove(id) {
    for (const name of [`${id}.json`, `${id}.jpg`]) {
      if (files.delete(name)) reportOutboxFilesControl.removed.push(name);
    }
  },
};

export const reportOutboxFilesModule = { __esModule: true, reportOutboxFiles };
