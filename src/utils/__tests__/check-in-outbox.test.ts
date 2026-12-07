/** sweeper-mobile-check-in AC-26, AC-28: the pure outbox store over injected files. */
import {
  createCheckInOutbox,
  expiredNotice,
  OUTBOX_MAX_AGE_MS,
  parseOutboxItem,
  partitionOutbox,
  pendingText,
  serializeOutboxItem,
  signedOutPendingText,
  type CheckInOutboxFiles,
  type OutboxItem,
} from '@/utils/check-in-outbox';

const ID = '5e0f0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-06T20:10:00Z');
const item = (patch: Partial<OutboxItem> = {}): OutboxItem => ({
  version: 1,
  clientRequestId: ID,
  routeId: 'r1',
  routeNumber: 1,
  routeLabel: 'Test Street North',
  ownerUid: 'sweeper-test-1',
  capturedAt: new Date(NOW - 60_000).toISOString(),
  rating: 4,
  location: { lat: 10.3005, lng: 123.8905, accuracyM: 12 },
  attempts: 0,
  lastOutcome: null,
  lastReason: null,
  ...patch,
});

function memoryFiles(): CheckInOutboxFiles & { files: Map<string, string>; removed: string[] } {
  const files = new Map<string, string>();
  const removed: string[] = [];
  return {
    files,
    removed,
    list: async () => [...files.keys()].filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)),
    readMeta: async (id) => files.get(`${id}.json`) ?? null,
    readPhoto: async (id) => files.get(`${id}.jpg`) ?? null,
    write: async (id, meta, photo) => {
      files.set(`${id}.jpg`, photo);
      files.set(`${id}.json`, meta);
    },
    writeMeta: async (id, meta) => {
      files.set(`${id}.json`, meta);
    },
    remove: async (id) => {
      for (const n of [`${id}.json`, `${id}.jpg`]) if (files.delete(n)) removed.push(n);
    },
  };
}

describe('outbox items', () => {
  it('round-trips and rejects malformed JSON', () => {
    expect(parseOutboxItem(serializeOutboxItem(item()))).toEqual(item());
    expect(parseOutboxItem(null)).toBeNull();
    expect(parseOutboxItem('{')).toBeNull();
    expect(parseOutboxItem(JSON.stringify({ ...item(), version: 2 }))).toBeNull();
    expect(parseOutboxItem(JSON.stringify({ ...item(), rating: 6 }))).toBeNull();
    expect(parseOutboxItem(JSON.stringify({ ...item(), clientRequestId: 'nope' }))).toBeNull();
  });

  it('writes json + jpg, updates, loads, and deletes both files', async () => {
    const files = memoryFiles();
    const outbox = createCheckInOutbox(files);
    await outbox.add(item(), '/9j/photo');
    expect([...files.files.keys()].sort()).toEqual([`${ID}.jpg`, `${ID}.json`]);
    await outbox.update(item({ attempts: 1, lastOutcome: 'retry', lastReason: 'network' }));
    expect(await outbox.load()).toEqual([item({ attempts: 1, lastOutcome: 'retry', lastReason: 'network' })]);
    expect(await outbox.photo(ID)).toBe('/9j/photo');
    await outbox.remove(ID);
    expect(files.removed).toEqual([`${ID}.json`, `${ID}.jpg`]);
    expect(await outbox.load()).toEqual([]);
  });

  it('deletes unreadable items at load', async () => {
    const files = memoryFiles();
    files.files.set('broken.json', 'not json');
    files.files.set('broken.jpg', 'x');
    expect(await createCheckInOutbox(files).load()).toEqual([]);
    expect(files.removed).toEqual(['broken.json', 'broken.jpg']);
  });
});

describe('purge (AC-28)', () => {
  it('splits expired (older than 24 h) and foreign items', () => {
    const fresh = item();
    const old = item({ clientRequestId: '5e0f0000-0000-4000-8000-000000000002', capturedAt: new Date(NOW - OUTBOX_MAX_AGE_MS - 1).toISOString() });
    const other = item({ clientRequestId: '5e0f0000-0000-4000-8000-000000000003', ownerUid: 'someone-else' });
    expect(partitionOutbox([fresh, old, other], { now: NOW, ownerUid: 'sweeper-test-1' })).toEqual({ keep: [fresh], expired: [old], foreign: [other] });
    // Signed out: nothing is foreign.
    expect(partitionOutbox([fresh, other], { now: NOW, ownerUid: null }).keep).toHaveLength(2);
  });

  it('texts', () => {
    expect(expiredNotice(1)).toBe('1 unsent check-in older than 24 hours was deleted.');
    expect(expiredNotice(3)).toBe('3 unsent check-ins older than 24 hours were deleted.');
    expect(pendingText(1)).toBe('1 check-in not sent yet');
    expect(pendingText(2)).toBe('2 check-ins not sent yet');
    expect(signedOutPendingText(1)).toBe('You have 1 check-in not sent yet. It is sent after you sign in again.');
    expect(signedOutPendingText(2)).toBe('You have 2 check-ins not sent yet. They are sent after you sign in again.');
  });
});
