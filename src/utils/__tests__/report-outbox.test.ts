/** inspector-reports-log D10 / AC21: the report outbox (pure parts and the store over injected files). */
import {
  createReportOutbox,
  parseReportOutboxItem,
  partitionReportOutbox,
  REPORT_OUTBOX_MAX_AGE_MS,
  reportExpiredNotice,
  reportPendingText,
  reportRejectedText,
  serializeReportOutboxItem,
  type ReportOutboxFiles,
  type ReportOutboxItem,
} from '@/utils/report-outbox';

const NOW = Date.parse('2026-12-03T10:00:00Z');

function item(over: Partial<ReportOutboxItem> = {}): ReportOutboxItem {
  return {
    version: 1,
    scanId: 'scanAbc123',
    ownerUid: 'uid-1',
    status: 'tampered',
    label: 'Fake ID',
    note: 'Seen at stall 4',
    location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 },
    hasPhoto: true,
    createdAt: new Date(NOW - 60_000).toISOString(),
    attempts: 1,
    lastOutcome: 'retry',
    lastError: 'network',
    ...over,
  };
}

describe('parse / serialize', () => {
  it('round-trips an item', () => {
    const it1 = item();
    expect(parseReportOutboxItem(serializeReportOutboxItem(it1))).toEqual(it1);
  });

  it('keeps a location without accuracy and a missing note as null', () => {
    const parsed = parseReportOutboxItem(JSON.stringify({ ...item(), note: undefined, location: { lat: 1, lng: 2 } }));
    expect(parsed?.note).toBeNull();
    expect(parsed?.location).toEqual({ lat: 1, lng: 2 });
    expect(parseReportOutboxItem(JSON.stringify({ ...item(), location: null }))?.location).toBeNull();
  });

  it.each([
    ['not JSON', '{'],
    ['null', null],
    ['wrong version', JSON.stringify({ ...item(), version: 2 })],
    ['unsafe scan ID', JSON.stringify({ ...item(), scanId: '../x' })],
    ['no owner', JSON.stringify({ ...item(), ownerUid: '' })],
    ['unknown status', JSON.stringify({ ...item(), status: 'weird' })],
    ['bad date', JSON.stringify({ ...item(), createdAt: 'nope' })],
    ['bad location', JSON.stringify({ ...item(), location: { lat: 'x', lng: 1 } })],
    ['bad accuracy', JSON.stringify({ ...item(), location: { lat: 1, lng: 1, accuracyM: 'x' } })],
    ['no photo flag', JSON.stringify({ ...item(), hasPhoto: 'yes' })],
    ['an array', '[]'],
  ])('rejects %s', (_, json) => {
    expect(parseReportOutboxItem(json)).toBeNull();
  });

  it('drops an unknown outcome or error code', () => {
    const parsed = parseReportOutboxItem(JSON.stringify({ ...item(), lastOutcome: 'final', lastError: 'boom' }));
    expect(parsed?.lastOutcome).toBeNull();
    expect(parsed?.lastError).toBeNull();
  });
});

describe('partitionReportOutbox', () => {
  it('expires items older than 24 h and purges another user’s items', () => {
    const fresh = item({ scanId: 'a' });
    const old = item({ scanId: 'b', createdAt: new Date(NOW - REPORT_OUTBOX_MAX_AGE_MS - 1).toISOString() });
    const edge = item({ scanId: 'c', createdAt: new Date(NOW - REPORT_OUTBOX_MAX_AGE_MS).toISOString() });
    const other = item({ scanId: 'd', ownerUid: 'uid-2' });
    const { keep, expired, foreign } = partitionReportOutbox([fresh, old, edge, other], { now: NOW, ownerUid: 'uid-1' });
    expect(keep.map((i) => i.scanId)).toEqual(['a', 'c']);
    expect(expired.map((i) => i.scanId)).toEqual(['b']);
    expect(foreign.map((i) => i.scanId)).toEqual(['d']);
  });

  it('signed out: nothing is foreign (kept on disk)', () => {
    const { keep, foreign } = partitionReportOutbox([item({ ownerUid: 'uid-2' })], { now: NOW, ownerUid: null });
    expect(keep).toHaveLength(1);
    expect(foreign).toHaveLength(0);
  });
});

describe('texts', () => {
  it('pluralizes', () => {
    expect(reportPendingText(1)).toBe('1 report not sent yet');
    expect(reportPendingText(2)).toBe('2 reports not sent yet');
    expect(reportExpiredNotice(1)).toBe('1 unsent report older than 24 hours was deleted.');
    expect(reportExpiredNotice(3)).toBe('3 unsent reports older than 24 hours were deleted.');
    expect(reportRejectedText('Fake ID', 'This scan is no longer on record.')).toBe(
      'The report for Fake ID could not be sent and was deleted. This scan is no longer on record.',
    );
  });
});

describe('createReportOutbox', () => {
  function memoryFiles() {
    const files = new Map<string, string>();
    /** Last write time per `.jpg` (ms), set by the test; unset = unknown. */
    const mtimes = new Map<string, number>();
    const api: ReportOutboxFiles = {
      list: async () => [...files.keys()].filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)),
      listPhotos: async () =>
        [...files.keys()].filter((n) => n.endsWith('.jpg')).map((n) => ({ id: n.slice(0, -4), modifiedAt: mtimes.get(n) ?? null })),
      readMeta: async (id) => files.get(`${id}.json`) ?? null,
      readPhoto: async (id) => files.get(`${id}.jpg`) ?? null,
      write: async (id, meta, photo) => {
        if (photo !== null) files.set(`${id}.jpg`, photo);
        files.set(`${id}.json`, meta);
      },
      writeMeta: async (id, meta) => void files.set(`${id}.json`, meta),
      removePhoto: async (id) => void files.delete(`${id}.jpg`),
      remove: async (id) => {
        files.delete(`${id}.json`);
        files.delete(`${id}.jpg`);
      },
    };
    return { files, mtimes, api };
  }

  it('adds with the photo, loads oldest first, deletes unreadable or misnamed items', async () => {
    const { files, api } = memoryFiles();
    const outbox = createReportOutbox(api);
    await outbox.add(item({ scanId: 'late', createdAt: new Date(NOW).toISOString() }), '/9j/late');
    await outbox.add(item({ scanId: 'early', createdAt: new Date(NOW - 5000).toISOString(), hasPhoto: false }), '/9j/ignored');
    files.set('junk.json', '{');
    files.set('renamed.json', serializeReportOutboxItem(item({ scanId: 'other' })));
    const loaded = await outbox.load();
    expect(loaded.map((i) => i.scanId)).toEqual(['early', 'late']);
    expect([...files.keys()].sort()).toEqual(['early.json', 'late.jpg', 'late.json']);
    expect(await outbox.photo('late')).toBe('/9j/late');
    // An item without a photo never stores one.
    expect(await outbox.photo('early')).toBeNull();
    await outbox.removePhoto('late');
    expect(await outbox.photo('late')).toBeNull();
    await outbox.remove('late');
    expect([...files.keys()]).toEqual(['early.json']);
  });

  // Fix cycle 1, defect 5: a .jpg left without its item (app killed between the photo and the
  // .json, an unreadable .json) or older than 24 h was never deleted.
  it('load deletes photos without a valid item that has a photo, and photos older than 24 h', async () => {
    const { files, mtimes, api } = memoryFiles();
    const outbox = createReportOutbox(api);
    await outbox.add(item({ scanId: 'kept' }), '/9j/kept');
    await outbox.add(item({ scanId: 'stale' }), '/9j/stale');
    mtimes.set('stale.jpg', NOW - REPORT_OUTBOX_MAX_AGE_MS - 1);
    await outbox.add(item({ scanId: 'nophoto', hasPhoto: false }), null);
    files.set('nophoto.jpg', '/9j/left-behind');
    files.set('orphan.jpg', '/9j/orphan');
    mtimes.set('orphan.jpg', NOW - 1000);
    files.set('broken.json', '{');
    files.set('unknown-age.jpg', '/9j/x');

    const loaded = await outbox.load(NOW);
    expect(loaded.map((i) => i.scanId).sort()).toEqual(['kept', 'nophoto', 'stale']);
    expect([...files.keys()].sort()).toEqual(['kept.jpg', 'kept.json', 'nophoto.json', 'stale.json']);
  });
});
