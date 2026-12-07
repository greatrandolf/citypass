/**
 * Firestore reads of the four sweeper collections the rules let active `streetSweeper` staff read
 * (street-sweepers-v2 "Mobile contract"; `isActiveSweeperStaff`). Never the server-only check-ins. The doc
 * mappers are pure and unit tested; cleaners are read by ID only (data minimisation).
 *
 * Reads use `getDocsFromServer`: when the server cannot be reached, `getDocs` resolves from the SDK's
 * memory cache (empty on a first load) instead of rejecting, which hid offline errors (AC-17).
 * `getDocsFromServer` rejects with `unavailable`, so the route list shows its error state.
 */
import { collection, documentId, getDocsFromServer, query, where } from 'firebase/firestore';

import type { Assignment, Cleaner, District, IsoWeekday, LastCheckIn, LatLng, SweeperRoute } from '@/services/sweepers';

import { getAppFirestore } from './firestore';

/** The raw reads `createFirebaseSweeperService` builds on (injected so the service is tested without Firebase). */
export type SweeperBackend = {
  districts(): Promise<District[]>;
  routes(districtId: string): Promise<SweeperRoute[]>;
  activeAssignments(): Promise<Assignment[]>;
  /** At most `CLEANER_CHUNK` IDs (Firestore's `in` limit). */
  cleanersChunk(ids: readonly string[]): Promise<Cleaner[]>;
};

/** Firestore `in` / `documentId() in` accepts at most 30 values. */
export const CLEANER_CHUNK = 30;

type Data = Record<string, unknown>;

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** A Firestore `Timestamp` (or an ISO string) as ISO, else null. */
export function isoOf(v: unknown): string | null {
  if (typeof v === 'string') return Number.isNaN(Date.parse(v)) ? null : new Date(v).toISOString();
  if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
    const d: unknown = v.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
  }
  return null;
}

function points(v: unknown): LatLng[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((p): p is Data => !!p && typeof p === 'object')
    .map((p) => ({ lat: num(p.lat, Number.NaN), lng: num(p.lng, Number.NaN) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

export function districtFromDoc(id: string, d: Data): District {
  return { id, name: str(d.name, id) };
}

function lastCheckInFromDoc(v: unknown): LastCheckIn | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Data;
  const at = isoOf(c.at);
  if (typeof c.checkInId !== 'string' || typeof c.assignmentId !== 'string' || typeof c.occurrenceDate !== 'string' || !at) return null;
  const rating = typeof c.rating === 'number' && Number.isInteger(c.rating) ? c.rating : null;
  return { checkInId: c.checkInId, assignmentId: c.assignmentId, occurrenceDate: c.occurrenceDate, at, rating };
}

export function routeFromDoc(id: string, d: Data): SweeperRoute {
  return {
    id,
    districtId: str(d.districtId),
    number: num(d.number),
    label: str(d.label),
    street: str(d.street),
    polygon: points(d.polygon),
    lastCheckIn: lastCheckInFromDoc(d.lastCheckIn),
  };
}

export function assignmentFromDoc(id: string, d: Data): Assignment {
  const days = Array.isArray(d.daysOfWeek) ? d.daysOfWeek.filter((x): x is IsoWeekday => Number.isInteger(x) && x >= 1 && x <= 7) : [];
  return {
    id,
    cleanerId: str(d.cleanerId),
    routeId: str(d.routeId),
    daysOfWeek: days,
    startMinute: num(d.startMinute),
    endMinute: num(d.endMinute),
    startDate: str(d.startDate),
    endDate: typeof d.endDate === 'string' ? d.endDate : null,
    status: d.status === 'active' ? 'active' : 'ended',
  };
}

export function cleanerFromDoc(id: string, d: Data): Cleaner {
  return { id, fullName: str(d.fullName, id) };
}

export const firestoreSweeperBackend: SweeperBackend = {
  async districts() {
    const snap = await getDocsFromServer(collection(getAppFirestore(), 'sweeperDistricts'));
    return snap.docs.map((doc) => districtFromDoc(doc.id, doc.data()));
  },
  async routes(districtId) {
    const snap = await getDocsFromServer(query(collection(getAppFirestore(), 'sweeperRoutes'), where('districtId', '==', districtId)));
    return snap.docs.map((doc) => routeFromDoc(doc.id, doc.data()));
  },
  async activeAssignments() {
    const snap = await getDocsFromServer(query(collection(getAppFirestore(), 'sweeperAssignments'), where('status', '==', 'active')));
    return snap.docs.map((doc) => assignmentFromDoc(doc.id, doc.data()));
  },
  async cleanersChunk(ids) {
    if (ids.length === 0) return [];
    const snap = await getDocsFromServer(query(collection(getAppFirestore(), 'sweeperCleaners'), where(documentId(), 'in', [...ids])));
    return snap.docs.map((doc) => cleanerFromDoc(doc.id, doc.data()));
  },
};
