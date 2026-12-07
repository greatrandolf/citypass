/** scan-report-photo AC6: retention of the captured report photo, with a fake file system. Synthetic URIs only. */
import { createReportPhotoStore, MAX_RELEASED_IDS, type ReportPhotoFiles, type Scheduler } from '@/utils/report-photo-store';

function setup() {
  const removed: string[] = [];
  const adopted: [string, string][] = [];
  const fs: ReportPhotoFiles = {
    adopt: (uri, scanId) => {
      adopted.push([uri, scanId]);
      return `kept/${scanId}.jpg`;
    },
    remove: (uri) => {
      removed.push(uri);
    },
  };
  // A manual "tick": queued callbacks run on flush(); cancel removes them.
  let queue: (() => void)[] = [];
  const schedule: Scheduler = (fn) => {
    queue.push(fn);
    return () => {
      queue = queue.filter((f) => f !== fn);
    };
  };
  const flush = () => {
    const run = queue;
    queue = [];
    run.forEach((fn) => fn());
  };
  return { store: createReportPhotoStore(fs, schedule), removed, adopted, flush };
}

describe('candidate', () => {
  it('keeps one candidate: the newer photo wins and the replaced file is removed', () => {
    const { store, removed } = setup();
    store.offerCandidate('a.jpg');
    store.offerCandidate('b.jpg');
    expect(removed).toEqual(['a.jpg']);
    store.offerCandidate('c.jpg', { preferred: true });
    expect(removed).toEqual(['a.jpg', 'b.jpg']);
    store.attach('s1', 'tampered');
    expect(store.get('s1')).toBe('kept/s1.jpg');
  });

  it('a preferred photo is not replaced by a later non-preferred one (that one is removed)', () => {
    const { store, removed, adopted } = setup();
    store.offerCandidate('id.jpg', { preferred: true });
    store.offerCandidate('blur.jpg');
    expect(removed).toEqual(['blur.jpg']);
    store.offerCandidate('id2.jpg', { preferred: true });
    expect(removed).toEqual(['blur.jpg', 'id.jpg']);
    store.attach('s1', 'id-mismatch');
    expect(adopted).toEqual([['id2.jpg', 's1']]);
  });

  it('discardCandidate removes it; attach then has nothing to keep', () => {
    const { store, removed } = setup();
    store.offerCandidate('a.jpg');
    store.discardCandidate();
    expect(removed).toEqual(['a.jpg']);
    store.attach('s1', 'not-registered');
    expect(store.get('s1')).toBeNull();
  });
});

describe('attach', () => {
  it.each(['valid', 'expired'] as const)('a %s result removes the photo and keeps nothing', (status) => {
    const { store, removed, adopted } = setup();
    store.offerCandidate('a.jpg');
    store.attach('s1', status);
    expect(removed).toEqual(['a.jpg']);
    expect(adopted).toEqual([]);
    expect(store.get('s1')).toBeNull();
    store.attach('s2', status, 'b.jpg');
    expect(removed).toEqual(['a.jpg', 'b.jpg']);
  });

  it.each(['not-registered', 'tampered', 'mismatch', 'revoked', 'id-mismatch'] as const)(
    'a %s result adopts the photo and removes the previous slot',
    (status) => {
      const { store, removed, adopted } = setup();
      store.attach('s1', status, 'one.jpg');
      expect(store.get('s1')).toBe('kept/s1.jpg');
      store.offerCandidate('two.jpg');
      store.attach('s2', status);
      expect(adopted).toEqual([
        ['one.jpg', 's1'],
        ['two.jpg', 's2'],
      ]);
      expect(removed).toEqual(['kept/s1.jpg']);
      expect(store.get('s1')).toBeNull();
      expect(store.get('s2')).toBe('kept/s2.jpg');
    },
  );

  it('a failed adopt removes the photo and keeps nothing', () => {
    const removed: string[] = [];
    const store = createReportPhotoStore({
      adopt: () => {
        throw new Error('disk full');
      },
      remove: (uri) => void removed.push(uri),
    });
    store.attach('s1', 'tampered', 'a.jpg');
    expect(removed).toEqual(['a.jpg']);
    expect(store.get('s1')).toBeNull();
  });

  it('notifies subscribers', () => {
    const { store } = setup();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    store.attach('s1', 'tampered', 'a.jpg');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.consume('s1');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('retain / release', () => {
  it('release removes the photo after the deferred tick', () => {
    const { store, removed, flush } = setup();
    store.attach('s1', 'tampered', 'a.jpg');
    store.retain('s1');
    store.release('s1');
    expect(removed).toEqual([]);
    expect(store.get('s1')).toBe('kept/s1.jpg');
    flush();
    expect(removed).toEqual(['kept/s1.jpg']);
    expect(store.get('s1')).toBeNull();
  });

  it('a retain before the tick cancels the delete (StrictMode / remount)', () => {
    const { store, removed, flush } = setup();
    store.attach('s1', 'tampered', 'a.jpg');
    store.retain('s1');
    store.release('s1');
    store.retain('s1');
    flush();
    expect(removed).toEqual([]);
    expect(store.get('s1')).toBe('kept/s1.jpg');
  });

  it('attach after release removes the photo at once (a late parallel photo)', () => {
    const { store, removed, adopted, flush } = setup();
    store.retain('s1');
    store.release('s1');
    flush();
    store.attach('s1', 'tampered', 'late.jpg');
    expect(adopted).toEqual([]);
    expect(removed).toEqual(['late.jpg']);
    expect(store.get('s1')).toBeNull();
  });

  // Fix cycle 1, D5: the released IDs are bounded (most recent MAX_RELEASED_IDS), not session-long.
  it('remembers only the most recent released scan IDs (bounded); late photos for those are still removed', () => {
    expect(MAX_RELEASED_IDS).toBeGreaterThanOrEqual(10);
    const { store, removed, adopted, flush } = setup();
    const ids = Array.from({ length: MAX_RELEASED_IDS + 5 }, (_, i) => `s${i}`);
    for (const id of ids) {
      store.retain(id);
      store.release(id);
      flush();
    }
    const recent = ids.slice(-MAX_RELEASED_IDS);
    recent.forEach((id) => store.attach(id, 'tampered', `late-${id}.jpg`));
    expect(adopted).toEqual([]);
    expect(removed).toEqual(recent.map((id) => `late-${id}.jpg`));
    // The oldest ID was forgotten: a (practically impossible) late photo for it is kept as usual.
    store.attach(ids[0], 'tampered', 'late-old.jpg');
    expect(adopted).toEqual([['late-old.jpg', ids[0]]]);
  });

  it('releasing another scan does not touch the kept photo', () => {
    const { store, removed, flush } = setup();
    store.attach('s1', 'tampered', 'a.jpg');
    store.retain('s2');
    store.release('s2');
    flush();
    expect(removed).toEqual([]);
    expect(store.get('s1')).toBe('kept/s1.jpg');
  });
});

describe('consume / clear', () => {
  it('consume removes the photo of that scan only', () => {
    const { store, removed } = setup();
    store.attach('s1', 'tampered', 'a.jpg');
    store.consume('s2');
    expect(removed).toEqual([]);
    store.consume('s1');
    expect(removed).toEqual(['kept/s1.jpg']);
    expect(store.get('s1')).toBeNull();
  });

  it('clear removes the candidate and the kept photo and cancels pending releases', () => {
    const { store, removed, flush } = setup();
    store.attach('s1', 'tampered', 'a.jpg');
    store.offerCandidate('b.jpg');
    store.retain('s1');
    store.release('s1');
    store.clear();
    expect([...removed].sort()).toEqual(['b.jpg', 'kept/s1.jpg']);
    flush();
    expect(removed).toHaveLength(2);
    expect(store.get('s1')).toBeNull();
  });
});
