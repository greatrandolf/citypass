/**
 * sweeper-mobile-check-in AC-17 (fix cycle 1, BUG-1 / BUG-2): the Firestore reads fail when the
 * server cannot be reached, instead of resolving from the SDK's offline cache. `firebase/firestore`
 * is replaced by a model of the real SDK's offline behaviour (`jest/fakes/firestore-sdk.ts`).
 */
import { firestoreSweeperBackend } from '@/services/firebase/sweeper-backend';

import { firestoreSdkControl, firestoreSdkModule } from '../../../jest/fakes/firestore-sdk';

jest.mock('firebase/firestore', () =>
  jest.requireActual<typeof import('../../../jest/fakes/firestore-sdk')>('../../../jest/fakes/firestore-sdk').firestoreSdkModule,
);
jest.mock('@/services/firebase/firestore', () => ({ getAppFirestore: () => ({}) }));

beforeEach(() => {
  firestoreSdkControl.reset();
  firestoreSdkControl.seed('sweeperDistricts', { 'district-2': { name: 'District 2' } });
  firestoreSdkControl.seed('sweeperRoutes', { r1: { districtId: 'district-2', number: 1, label: 'Test Street North' } });
  firestoreSdkControl.seed('sweeperAssignments', { a1: { routeId: 'r1', cleanerId: 'c1', status: 'active' } });
  firestoreSdkControl.seed('sweeperCleaners', { c1: { fullName: 'SAMPLE, ALPHA' } });
});

const READS = {
  districts: () => firestoreSweeperBackend.districts(),
  routes: () => firestoreSweeperBackend.routes('district-2'),
  activeAssignments: () => firestoreSweeperBackend.activeAssignments(),
  cleanersChunk: () => firestoreSweeperBackend.cleanersChunk(['c1']),
};

describe('the SDK model', () => {
  it('resolves getDocs from the (empty) cache when offline, like firebase 13', async () => {
    firestoreSdkControl.setOnline(false);
    const snap = await firestoreSdkModule.getDocs(firestoreSdkModule.collection({}, 'sweeperDistricts'));
    expect(snap.size).toBe(0);
    expect(snap.metadata.fromCache).toBe(true);
  });
});

describe('Firestore reads (AC-17)', () => {
  it('reads from the server when it can be reached', async () => {
    expect(await READS.districts()).toEqual([{ id: 'district-2', name: 'District 2' }]);
    expect((await READS.routes()).map((r) => r.id)).toEqual(['r1']);
    expect((await READS.activeAssignments()).map((a) => a.id)).toEqual(['a1']);
    expect(await READS.cleanersChunk()).toEqual([{ id: 'c1', fullName: 'SAMPLE, ALPHA' }]);
  });

  it.each(Object.keys(READS) as (keyof typeof READS)[])('%s rejects with unavailable on a first load while offline (BUG-1)', async (name) => {
    firestoreSdkControl.setOnline(false);
    await expect(READS[name]()).rejects.toMatchObject({ code: 'unavailable' });
  });

  it.each(Object.keys(READS) as (keyof typeof READS)[])('%s rejects while offline after an earlier load, never serving the cache (BUG-2)', async (name) => {
    await READS[name]();
    firestoreSdkControl.setOnline(false);
    await expect(READS[name]()).rejects.toMatchObject({ code: 'unavailable' });
  });
});
