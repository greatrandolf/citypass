/** TEST-ONLY in-memory SweeperService (replaces Firestore and the `submitRouteCheckIn` callable in Jest). */
import {
  CheckInError,
  type Assignment,
  type CheckInAccepted,
  type Cleaner,
  type District,
  type SweeperRoute,
  type CheckInErrorReason,
  type CheckInRequest,
  type SweeperService,
} from '@/services/sweepers';
import { checkInWindow, liveAssignments } from '@/utils/sweeper-schedule';

import { FIXTURE_CLEANERS, FIXTURE_DISTRICTS, fixtureAssignments, fixtureRoutes } from '../fixtures/sweepers';

/** What the next `submitCheckIn` does: accept, reject with a reason, or reject with any error. */
export type SubmitOutcome = 'accept' | CheckInErrorReason | Error;

type LoadMethod = 'listDistricts' | 'listRoutes' | 'listActiveAssignments' | 'getCleaners';

export type FakeSweeperService = SweeperService & {
  readonly __calls: {
    listDistricts: number;
    listRoutes: string[];
    listActiveAssignments: number;
    getCleaners: string[][];
    prepareJpeg: string[];
    submitCheckIn: CheckInRequest[];
  };
  /** The data the fake serves (mutable per test). */
  readonly __data: { districts: District[]; routes: SweeperRoute[]; assignments: Assignment[]; cleaners: Cleaner[] };
  /** Queues outcomes for the next `submitCheckIn` calls (default: accept). */
  __setSubmitOutcome(...outcomes: SubmitOutcome[]): void;
  /** Every load method (or one) rejects with `error` until cleared with null. */
  __setFailure(error: Error | null, method?: LoadMethod): void;
  /** `prepareJpeg` rejects with `error` until cleared with null. */
  __setPrepareFailure(error: Error | null): void;
  /** `submitCheckIn` calls stay pending until `release()`. */
  __holdSubmit(): { release: () => void };
  __reset(): void;
};

export const FAKE_JPEG_BASE64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP////8=';

export function createFakeSweeperService(): FakeSweeperService {
  const calls: FakeSweeperService['__calls'] = {
    listDistricts: 0,
    listRoutes: [],
    listActiveAssignments: 0,
    getCleaners: [],
    prepareJpeg: [],
    submitCheckIn: [],
  };
  const data: FakeSweeperService['__data'] = {
    districts: FIXTURE_DISTRICTS.slice(),
    routes: fixtureRoutes(),
    assignments: fixtureAssignments(),
    cleaners: FIXTURE_CLEANERS.slice(),
  };
  let outcomes: SubmitOutcome[] = [];
  let failures = new Map<LoadMethod | 'all', Error>();
  let prepareFailure: Error | null = null;
  let gate: Promise<void> | null = null;
  const stored = new Map<string, CheckInAccepted>();

  const fail = (method: LoadMethod) => {
    const error = failures.get(method) ?? failures.get('all');
    if (error) throw error;
  };
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

  function accept(req: CheckInRequest): CheckInAccepted {
    const previous = stored.get(req.clientRequestId);
    if (previous) return { ...previous, duplicate: true };
    const now = new Date();
    const route = data.routes.find((r) => r.id === req.routeId);
    if (!route) throw new CheckInError('route-not-found');
    const live = liveAssignments(route.id, data.assignments, now);
    const found = live.map((a) => ({ a, occ: checkInWindow(a, now) })).find((x) => x.occ);
    if (!found?.occ) throw new CheckInError('no-active-shift');
    const res: CheckInAccepted = {
      checkInId: req.clientRequestId,
      routeId: route.id,
      assignmentId: found.a.id,
      cleanerId: found.a.cleanerId,
      occurrence: { date: found.occ.date, start: found.occ.start.toISOString(), end: found.occ.end.toISOString() },
      receivedAt: now.toISOString(),
      duplicate: false,
      rating: req.rating,
    };
    stored.set(req.clientRequestId, res);
    route.lastCheckIn = {
      checkInId: res.checkInId,
      assignmentId: res.assignmentId,
      occurrenceDate: res.occurrence.date,
      at: res.receivedAt,
      rating: req.rating,
    };
    return res;
  }

  return {
    __calls: calls,
    __data: data,
    __setSubmitOutcome(...next) {
      outcomes = [...outcomes, ...next];
    },
    __setFailure(error, method) {
      if (error === null) failures = new Map();
      else failures.set(method ?? 'all', error);
    },
    __setPrepareFailure(error) {
      prepareFailure = error;
    },
    __holdSubmit() {
      let release: () => void = () => undefined;
      gate = new Promise<void>((resolve) => {
        release = () => {
          gate = null;
          resolve();
        };
      });
      return { release };
    },
    __reset() {
      calls.listDistricts = 0;
      calls.listRoutes.length = 0;
      calls.listActiveAssignments = 0;
      calls.getCleaners.length = 0;
      calls.prepareJpeg.length = 0;
      calls.submitCheckIn.length = 0;
      data.districts = FIXTURE_DISTRICTS.slice();
      data.routes = fixtureRoutes();
      data.assignments = fixtureAssignments();
      data.cleaners = FIXTURE_CLEANERS.slice();
      outcomes = [];
      failures = new Map();
      prepareFailure = null;
      gate = null;
      stored.clear();
    },

    async listDistricts() {
      calls.listDistricts += 1;
      fail('listDistricts');
      return copy(data.districts).sort((a, b) => a.name.localeCompare(b.name));
    },
    async listRoutes(districtId) {
      calls.listRoutes.push(districtId);
      fail('listRoutes');
      return copy(data.routes.filter((r) => r.districtId === districtId)).sort((a, b) => a.number - b.number);
    },
    async listActiveAssignments() {
      calls.listActiveAssignments += 1;
      fail('listActiveAssignments');
      return copy(data.assignments.filter((a) => a.status === 'active'));
    },
    async getCleaners(ids) {
      calls.getCleaners.push([...ids]);
      fail('getCleaners');
      return copy(data.cleaners.filter((c) => ids.includes(c.id)));
    },
    async prepareJpeg(photoUri) {
      calls.prepareJpeg.push(photoUri);
      if (prepareFailure) throw prepareFailure;
      return FAKE_JPEG_BASE64;
    },
    async submitCheckIn(req) {
      calls.submitCheckIn.push({ ...req, location: { ...req.location } });
      if (gate) await gate;
      const next = outcomes.shift() ?? 'accept';
      if (next instanceof Error) throw next;
      if (next !== 'accept') throw new CheckInError(next);
      return accept(req);
    },
  };
}
