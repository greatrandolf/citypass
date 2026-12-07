/**
 * The check-in outbox on disk (plan M8): `Paths.document/sweeper-outbox/{clientRequestId}.json` and
 * `.jpg` (expo-file-system `File` / `Directory`, SDK 58). The document directory survives an app
 * restart (unlike the cache), so unsent check-ins are kept until sent, discarded, or 24 h old.
 * Web: `check-in-outbox-files.web.ts` (no files). Jest: `jest/fakes/check-in-outbox-files.ts`.
 */
import { Directory, File, Paths } from 'expo-file-system';

import type { CheckInOutboxFiles } from '@/utils/check-in-outbox';

const DIR_NAME = 'sweeper-outbox';
/** IDs are UUIDs; anything else never becomes a path segment. */
const SAFE_ID = /^[A-Za-z0-9-]{1,64}$/;

function outboxDir(): Directory {
  return new Directory(Paths.document, DIR_NAME);
}

function fileOf(id: string, ext: 'json' | 'jpg'): File {
  if (!SAFE_ID.test(id)) throw new Error('Invalid outbox ID.');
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

export const checkInOutboxFiles: CheckInOutboxFiles = {
  async list() {
    const dir = outboxDir();
    if (!dir.exists) return [];
    return dir
      .list()
      .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.json'))
      .map((file) => file.name.slice(0, -'.json'.length))
      .filter((id) => SAFE_ID.test(id));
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
    await writeFile(fileOf(id, 'jpg'), photoBase64, 'base64');
    await writeFile(fileOf(id, 'json'), meta, 'utf8');
  },
  async writeMeta(id, meta) {
    await writeFile(fileOf(id, 'json'), meta, 'utf8');
  },
  async remove(id) {
    deleteQuietly(id, 'json');
    deleteQuietly(id, 'jpg');
  },
};
