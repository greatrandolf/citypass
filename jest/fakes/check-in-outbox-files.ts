/**
 * TEST-ONLY fake of `@/services/check-in-outbox-files`: an in-memory folder that survives remounts
 * within a test (a simulated app restart), reset before every test. Records every write and removal
 * by file name (`{id}.json`, `{id}.jpg`).
 */
import type { CheckInOutboxFiles } from '@/utils/check-in-outbox';

const files = new Map<string, string>();

export const outboxFilesControl = {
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
  /** Puts an item on "disk" directly (as if left by an earlier app run). */
  seed(id: string, meta: object, photoBase64 = '/9j/seed') {
    files.set(`${id}.jpg`, photoBase64);
    files.set(`${id}.json`, JSON.stringify(meta));
  },
  reset() {
    files.clear();
    outboxFilesControl.written.length = 0;
    outboxFilesControl.removed.length = 0;
    outboxFilesControl.failNextWrite = false;
  },
};

const checkInOutboxFiles: CheckInOutboxFiles = {
  async list() {
    return [...files.keys()].filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5));
  },
  async readMeta(id) {
    return files.get(`${id}.json`) ?? null;
  },
  async readPhoto(id) {
    return files.get(`${id}.jpg`) ?? null;
  },
  async write(id, meta, photoBase64) {
    if (outboxFilesControl.failNextWrite) {
      outboxFilesControl.failNextWrite = false;
      throw new Error('disk full');
    }
    files.set(`${id}.jpg`, photoBase64);
    files.set(`${id}.json`, meta);
    outboxFilesControl.written.push(`${id}.jpg`, `${id}.json`);
  },
  async writeMeta(id, meta) {
    files.set(`${id}.json`, meta);
    outboxFilesControl.written.push(`${id}.json`);
  },
  async remove(id) {
    for (const name of [`${id}.json`, `${id}.jpg`]) {
      if (files.delete(name)) outboxFilesControl.removed.push(name);
    }
  },
};

export const checkInOutboxFilesModule = { __esModule: true, checkInOutboxFiles };
