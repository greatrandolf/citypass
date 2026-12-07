/**
 * TEST-ONLY in-memory model of the `firebase/firestore` reads that `services/firebase/sweeper-backend.ts`
 * uses, including the SDK's offline behaviour. Checked against firebase 13 (the app's version) with the
 * emulator host set to an unreachable 127.0.0.1 port:
 * - `getDocs` does NOT reject when the server cannot be reached: it resolves from the memory cache
 *   (empty on a first load, the last server result later) with `metadata.fromCache === true`.
 * - `getDocsFromServer` rejects with a `FirestoreError` whose `code` is `'unavailable'`.
 * Used with `jest.mock('firebase/firestore', () => jest.requireActual('<path>/jest/fakes/firestore-sdk').firestoreSdkModule)`.
 */
type Data = Record<string, unknown>;

const DOCUMENT_ID = '__name__';

type Filter = { field: string; op: '==' | 'in'; value: unknown };
type QueryRef = { readonly path: string; readonly filters: readonly Filter[] };

export class FakeFirestoreError extends Error {
  readonly name = 'FirebaseError';
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

type Snapshot = {
  docs: { id: string; data: () => Data }[];
  size: number;
  empty: boolean;
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
};

const server = new Map<string, Map<string, Data>>();
/** Documents the client has received from the server (the SDK's memory cache). */
const cache = new Map<string, Map<string, Data>>();
let online = true;
/** A server refusal (e.g. `permission-denied` from the security rules) for every server read, or null. */
let refusal: string | null = null;
const calls = { getDocs: 0, getDocsFromServer: 0 };

const copy = (d: Data): Data => JSON.parse(JSON.stringify(d)) as Data;

function matches(id: string, data: Data, f: Filter): boolean {
  const v = f.field === DOCUMENT_ID ? id : data[f.field];
  return f.op === '==' ? v === f.value : Array.isArray(f.value) && f.value.includes(v);
}

function run(store: Map<string, Map<string, Data>>, q: QueryRef): [string, Data][] {
  return [...(store.get(q.path) ?? new Map<string, Data>()).entries()].filter(([id, d]) => q.filters.every((f) => matches(id, d, f)));
}

function snapshot(rows: [string, Data][], fromCache: boolean): Snapshot {
  const docs = rows.map(([id, d]) => ({ id, data: () => copy(d) }));
  return { docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache, hasPendingWrites: false } };
}

function fromServer(q: QueryRef): Snapshot {
  const rows = run(server, q);
  const cached = cache.get(q.path) ?? new Map<string, Data>();
  for (const [id, d] of rows) cached.set(id, copy(d));
  cache.set(q.path, cached);
  return snapshot(rows, false);
}

export const firestoreSdkModule = {
  collection(_db: unknown, path: string): QueryRef {
    return { path, filters: [] };
  },
  documentId(): string {
    return DOCUMENT_ID;
  },
  where(field: string, op: Filter['op'], value: unknown): Filter {
    return { field, op, value };
  },
  query(ref: QueryRef, ...filters: Filter[]): QueryRef {
    return { path: ref.path, filters: [...ref.filters, ...filters] };
  },
  /** Like the SDK: offline, it resolves from the cache instead of rejecting. */
  async getDocs(q: QueryRef): Promise<Snapshot> {
    calls.getDocs += 1;
    return online ? fromServer(q) : snapshot(run(cache, q), true);
  },
  /** Like the SDK: offline, it rejects with `unavailable`. */
  async getDocsFromServer(q: QueryRef): Promise<Snapshot> {
    calls.getDocsFromServer += 1;
    if (refusal) throw new FakeFirestoreError(refusal, 'Missing or insufficient permissions.');
    if (!online) throw new FakeFirestoreError('unavailable', 'Failed to get documents from server. (However, these documents may exist in the local cache.)');
    return fromServer(q);
  },
};

export const firestoreSdkControl = {
  calls,
  /** Whether the Firestore server can be reached. */
  setOnline(next: boolean) {
    online = next;
  },
  /** Every server read is refused with `code` (e.g. `permission-denied`) until cleared with null. */
  refuse(code: string | null) {
    refusal = code;
  },
  /** Puts documents on the server. */
  seed(path: string, docs: Record<string, Data>) {
    const col = server.get(path) ?? new Map<string, Data>();
    for (const [id, d] of Object.entries(docs)) col.set(id, copy(d));
    server.set(path, col);
  },
  reset() {
    server.clear();
    cache.clear();
    online = true;
    refusal = null;
    calls.getDocs = 0;
    calls.getDocsFromServer = 0;
  },
};
