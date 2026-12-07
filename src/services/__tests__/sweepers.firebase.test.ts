/** sweeper-mobile-check-in AC-16, AC-22, AC-24: the Firebase sweeper service with injected backend and callable. */
import type { CallFn } from '@/services/firebase/callables';
import { assignmentFromDoc, CLEANER_CHUNK, cleanerFromDoc, districtFromDoc, isoOf, routeFromDoc, type SweeperBackend } from '@/services/firebase/sweeper-backend';
import { createFirebaseSweeperService, toCheckInError, toWireCheckIn } from '@/services/sweepers.firebase';
import { CheckInError, type CheckInRequest } from '@/services/sweepers';

const ts = (iso: string) => ({ toDate: () => new Date(iso) });

function backend(patch: Partial<SweeperBackend> = {}): SweeperBackend {
  return {
    districts: jest.fn(async () => [
      { id: 'd10', name: 'District 10' },
      { id: 'd2', name: 'District 2' },
    ]),
    routes: jest.fn(async () => [routeFromDoc('b', { number: 2 }), routeFromDoc('a', { number: 1 })]),
    activeAssignments: jest.fn(async () => []),
    cleanersChunk: jest.fn(async (ids: readonly string[]) => ids.map((id) => ({ id, fullName: `Name ${id}` }))),
    ...patch,
  };
}

const REQ: CheckInRequest = {
  clientRequestId: '5e0f0000-0000-4000-8000-000000000001',
  routeId: 'r1',
  location: { lat: 10.3005, lng: 123.8905, accuracyM: 12 },
  photoBase64: '/9j/abc=',
  capturedAt: '2026-12-06T20:11:00.000Z',
  rating: 4,
};

const DTO = {
  checkInId: REQ.clientRequestId,
  routeId: 'r1',
  assignmentId: 'a1',
  cleanerId: 'CEB-SWP-2026-0001',
  occurrence: { date: '2026-12-07', start: '2026-12-06T20:00:00.000Z', end: '2026-12-07T00:00:00.000Z' },
  receivedAt: '2026-12-06T20:12:00.000Z',
  duplicate: false,
};

const prepareJpeg = jest.fn(async () => ({ base64: '/9j/resized', cleanup: jest.fn() }));

describe('doc mappers', () => {
  it('maps polygons, timestamps and lastCheckIn.rating (absent → null)', () => {
    const route = routeFromDoc('r1', {
      districtId: 'd2',
      number: 1,
      label: 'Test',
      street: 'St',
      polygon: [{ lat: 10.3, lng: 123.89 }, { lat: 'x', lng: 1 }, { lat: 10.31, lng: 123.9 }],
      lastCheckIn: { checkInId: 'c', assignmentId: 'a1', cleanerId: 'x', occurrenceDate: '2026-12-07', at: ts('2026-12-06T20:12:00Z') },
    });
    expect(route.polygon).toEqual([{ lat: 10.3, lng: 123.89 }, { lat: 10.31, lng: 123.9 }]);
    expect(route.lastCheckIn).toEqual({ checkInId: 'c', assignmentId: 'a1', occurrenceDate: '2026-12-07', at: '2026-12-06T20:12:00.000Z', rating: null });
    expect(routeFromDoc('r1', { lastCheckIn: { checkInId: 'c', assignmentId: 'a', occurrenceDate: 'd', at: ts('2026-12-06T20:12:00Z'), rating: 4 } }).lastCheckIn?.rating).toBe(4);
    expect(routeFromDoc('r1', { lastCheckIn: null }).lastCheckIn).toBeNull();
    expect(isoOf('nope')).toBeNull();
    expect(districtFromDoc('d2', { name: 'District 2', outline: [] })).toEqual({ id: 'd2', name: 'District 2' });
    expect(cleanerFromDoc('c1', { fullName: 'SAMPLE, ALPHA', status: 'active' })).toEqual({ id: 'c1', fullName: 'SAMPLE, ALPHA' });
    expect(
      assignmentFromDoc('a1', { cleanerId: 'c1', routeId: 'r1', daysOfWeek: [1, 9, 2], startMinute: 240, endMinute: 480, startDate: '2026-12-01', endDate: null, status: 'active' }),
    ).toEqual({ id: 'a1', cleanerId: 'c1', routeId: 'r1', daysOfWeek: [1, 2], startMinute: 240, endMinute: 480, startDate: '2026-12-01', endDate: null, status: 'active' });
  });
});

describe('reads (AC-16)', () => {
  it('sorts districts by name (numeric) and routes by number', async () => {
    const svc = createFirebaseSweeperService({ backend: backend(), call: jest.fn() as unknown as CallFn, prepareJpeg });
    expect((await svc.listDistricts()).map((d) => d.id)).toEqual(['d2', 'd10']);
    expect((await svc.listRoutes('d2')).map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('reads only the requested cleaners, deduplicated, in chunks of 30', async () => {
    const b = backend();
    const svc = createFirebaseSweeperService({ backend: b, call: jest.fn() as unknown as CallFn, prepareJpeg });
    const ids = Array.from({ length: 31 }, (_, i) => `c${i}`);
    const cleaners = await svc.getCleaners([...ids, 'c0', '']);
    expect(CLEANER_CHUNK).toBe(30);
    expect(b.cleanersChunk).toHaveBeenCalledTimes(2);
    expect((b.cleanersChunk as jest.Mock).mock.calls[0][0]).toHaveLength(30);
    expect((b.cleanersChunk as jest.Mock).mock.calls[1][0]).toEqual(['c30']);
    expect(cleaners).toHaveLength(31);
  });

  it('prepareJpeg returns the base64 and cleans up the temp file', async () => {
    const cleanup = jest.fn();
    const svc = createFirebaseSweeperService({ backend: backend(), call: jest.fn() as unknown as CallFn, prepareJpeg: async () => ({ base64: '/9j/x', cleanup }) });
    await expect(svc.prepareJpeg('file:///cache/photo.jpg')).resolves.toBe('/9j/x');
    expect(cleanup).toHaveBeenCalled();
  });
});

describe('submitCheckIn (AC-22, AC-24)', () => {
  it('sends the wire body with photo and rating, and maps the response', async () => {
    const call = jest.fn(async (_name: string, _body: unknown) => ({ ...DTO, rating: 4 }));
    const svc = createFirebaseSweeperService({ backend: backend(), call: call as unknown as CallFn, prepareJpeg });
    await expect(svc.submitCheckIn(REQ)).resolves.toEqual({ ...DTO, rating: 4 });
    expect(call).toHaveBeenCalledWith('submitRouteCheckIn', {
      clientRequestId: REQ.clientRequestId,
      routeId: 'r1',
      location: { lat: 10.3005, lng: 123.8905, accuracyM: 12 },
      photo: { contentType: 'image/jpeg', data: '/9j/abc=' },
      capturedAt: '2026-12-06T20:11:00.000Z',
      rating: 4,
    });
    expect(toWireCheckIn(REQ)).toEqual(call.mock.calls[0][1]);
  });

  it('a server without ratings yet answers rating null', async () => {
    const call = jest.fn(async () => DTO);
    const svc = createFirebaseSweeperService({ backend: backend(), call: call as unknown as CallFn, prepareJpeg });
    expect((await svc.submitCheckIn(REQ)).rating).toBeNull();
  });

  const err = (code: string, reason?: string) => Object.assign(new Error('x'), { code: `functions/${code}`, details: reason ? { reason } : undefined });

  it.each([
    [err('failed-precondition', 'outside-route'), 'outside-route'],
    [err('failed-precondition', 'low-accuracy'), 'low-accuracy'],
    [err('failed-precondition', 'no-active-shift'), 'no-active-shift'],
    [err('failed-precondition', 'photo-invalid'), 'photo-invalid'],
    [err('failed-precondition', 'something-new'), 'invalid-request'],
    [err('not-found', 'route-not-found'), 'route-not-found'],
    [err('permission-denied', 'not-owner'), 'not-owner'],
    [err('permission-denied'), 'not-authorized'],
    [err('unauthenticated'), 'not-authorized'],
    [err('invalid-argument'), 'invalid-request'],
    [err('unavailable'), 'network'],
    [err('internal'), 'network'],
    [err('deadline-exceeded'), 'network'],
    [err('resource-exhausted'), 'network'],
    [new TypeError('Network request failed'), 'network'],
  ])('maps %p to %s', async (error, reason) => {
    expect(toCheckInError(error).reason).toBe(reason);
    const svc = createFirebaseSweeperService({ backend: backend(), call: jest.fn(async () => Promise.reject(error)) as unknown as CallFn, prepareJpeg });
    await expect(svc.submitCheckIn(REQ)).rejects.toMatchObject({ name: 'CheckInError', reason });
  });

  it('keeps a CheckInError as is', () => {
    const e = new CheckInError('not-owner');
    expect(toCheckInError(e)).toBe(e);
  });
});
