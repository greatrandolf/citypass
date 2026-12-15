/**
 * The report outbox on disk (inspector-reports-log D10, Q3): `Paths.cache/report-outbox/{scanId}.json`
 * and `.jpg` (expo-file-system `File` / `Directory`, SDK 58). The app cache only: never the
 * gallery, AsyncStorage or the document directory; the OS may clear it, and items older than 24 h
 * are deleted by the outbox. Not touched by `sweepReportPhotos` (a different folder).
 * Web: `report-outbox-files.web.ts` (in memory). Jest: `jest/fakes/report-outbox-files.ts`.
 */
import { Directory, File, Paths } from 'expo-file-system';

import { SAFE_SCAN_ID, type ReportOutboxFiles } from '@/utils/report-outbox';

const DIR_NAME = 'report-outbox';

function outboxDir(): Directory {
  return new Directory(Paths.cache, DIR_NAME);
}

function fileOf(id: string, ext: 'json' | 'jpg'): File {
  if (!SAFE_SCAN_ID.test(id)) throw new Error('Invalid report outbox ID.');
  return new File(outboxDir(), `${id}.${ext}`);
}

function deleteQuietly(id: string, ext: 'json' | 'jpg'): void {
  try {
    const file = fileOf(id, ext);
    if (file.exists) file.delete();
  } catch {
    // Best effort: a missing file is already gone.
  }
}

async function writeFile(file: File, content: string, encoding: 'utf8' | 'base64'): Promise<void> {
  file.create({ intermediates: true, overwrite: true });
  await file.write(content, { encoding });
}

export const reportOutboxFiles: ReportOutboxFiles = {
  async list() {
    const dir = outboxDir();
    if (!dir.exists) return [];
    return dir
      .list()
      .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.json'))
      .map((file) => file.name.slice(0, -'.json'.length))
      .filter((id) => SAFE_SCAN_ID.test(id));
  },
  async listPhotos() {
    const dir = outboxDir();
    if (!dir.exists) return [];
    return dir
      .list()
      .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.jpg'))
      .map((file) => ({ id: file.name.slice(0, -'.jpg'.length), modifiedAt: file.lastModified ?? null }))
      .filter(({ id }) => SAFE_SCAN_ID.test(id));
  },
  async readMeta(id) {
    try {
      const file = fileOf(id, 'json');
      return file.exists ? await file.text() : null;
    } catch {
      return null;
    }
  },
  async readPhoto(id) {
    try {
      const file = fileOf(id, 'jpg');
      return file.exists ? await file.base64() : null;
    } catch {
      return null;
    }
  },
  async write(id, meta, photoBase64) {
    outboxDir().create({ idempotent: true, intermediates: true });
    if (photoBase64 !== null) await writeFile(fileOf(id, 'jpg'), photoBase64, 'base64');
    else deleteQuietly(id, 'jpg');
    await writeFile(fileOf(id, 'json'), meta, 'utf8');
  },
  async writeMeta(id, meta) {
    await writeFile(fileOf(id, 'json'), meta, 'utf8');
  },
  async removePhoto(id) {
    deleteQuietly(id, 'jpg');
  },
  async remove(id) {
    deleteQuietly(id, 'json');
    deleteQuietly(id, 'jpg');
  },
};
