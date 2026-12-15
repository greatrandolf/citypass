/**
 * Web: the report outbox in memory only (inspector-reports-log, "Web (Verifier)"): a report that
 * could not be sent is kept until the tab closes. There is never a photo on web.
 */
import type { ReportOutboxFiles } from '@/utils/report-outbox';

const files = new Map<string, string>();

export const reportOutboxFiles: ReportOutboxFiles = {
  async list() {
    return [...files.keys()].filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -'.json'.length));
  },
  async listPhotos() {
    return [...files.keys()].filter((n) => n.endsWith('.jpg')).map((n) => ({ id: n.slice(0, -'.jpg'.length), modifiedAt: null }));
  },
  async readMeta(id) {
    return files.get(`${id}.json`) ?? null;
  },
  async readPhoto(id) {
    return files.get(`${id}.jpg`) ?? null;
  },
  async write(id, meta, photoBase64) {
    if (photoBase64 !== null) files.set(`${id}.jpg`, photoBase64);
    else files.delete(`${id}.jpg`);
    files.set(`${id}.json`, meta);
  },
  async writeMeta(id, meta) {
    files.set(`${id}.json`, meta);
  },
  async removePhoto(id) {
    files.delete(`${id}.jpg`);
  },
  async remove(id) {
    files.delete(`${id}.json`);
    files.delete(`${id}.jpg`);
  },
};
