/**
 * TEST-ONLY synthetic Street Sweepers data (sweeper-mobile-check-in). Fictional names, test squares
 * in Cebu City; nothing here is real staff, cleaner or route data. Times are fixed instants.
 */
import type { Assignment, Cleaner, District, LatLng, SweeperRoute } from '@/services/sweepers';

/** Mon 2026-12-07 04:10 Manila (UTC+8). */
export const MON_0410 = new Date('2026-12-06T20:10:00.000Z');
/** Mon 2026-12-07 04:12 Manila. */
export const MON_0412 = new Date('2026-12-06T20:12:00.000Z');
/** Mon 2026-12-07 08:00 Manila: the 4–8 AM shift has ended. */
export const MON_0800 = new Date('2026-12-07T00:00:00.000Z');

/** A ~110 m square near downtown Cebu, `k` steps north so routes never overlap. */
export function square(k: number): LatLng[] {
  const lat = 10.3 + k * 0.002;
  return [
    { lat, lng: 123.89 },
    { lat, lng: 123.891 },
    { lat: lat + 0.001, lng: 123.891 },
    { lat: lat + 0.001, lng: 123.89 },
  ];
}

/** The centre of `square(k)`. */
export const centerOf = (k: number): LatLng => ({ lat: 10.3 + k * 0.002 + 0.0005, lng: 123.8905 });
/** 500 m north of `square(k)`: outside it. */
export const outsideOf = (k: number): LatLng => ({ lat: 10.3 + k * 0.002 + 0.0045, lng: 123.8905 });

export const FIXTURE_DISTRICTS: District[] = [
  { id: 'district-3', name: 'District 3' },
  { id: 'district-2', name: 'District 2' },
];

export const CLEANER_IDS = ['CEB-SWP-2026-0001', 'CEB-SWP-2026-0002', 'CEB-SWP-2026-0003', 'CEB-SWP-2026-0004'] as const;

export const FIXTURE_CLEANERS: Cleaner[] = [
  { id: CLEANER_IDS[0], fullName: 'SAMPLE, ALPHA' },
  { id: CLEANER_IDS[1], fullName: 'SAMPLE, BRAVO' },
  { id: CLEANER_IDS[2], fullName: 'SAMPLE, CHARLIE' },
  { id: CLEANER_IDS[3], fullName: 'SAMPLE, DELTA' },
];

/**
 * District 2 at Mon 04:10: r1 awaiting check-in (ALPHA), r2 checked in at 4:05 AM (BRAVO), r3 off
 * shift (CHARLIE, weekends), r4 unassigned. District 3 has one route (DELTA), never loaded with District 2.
 */
export function fixtureRoutes(): SweeperRoute[] {
  return [
    { id: 'r1', districtId: 'district-2', number: 1, label: 'Test Street North', street: 'Test St', polygon: square(0), lastCheckIn: null },
    {
      id: 'r2',
      districtId: 'district-2',
      number: 2,
      label: 'Test Street South',
      street: 'Test St',
      polygon: square(1),
      lastCheckIn: { checkInId: 'c-old', assignmentId: 'a2', occurrenceDate: '2026-12-07', at: '2026-12-06T20:05:00.000Z', rating: 5 },
    },
    { id: 'r3', districtId: 'district-2', number: 3, label: 'Sample Avenue', street: '', polygon: square(2), lastCheckIn: null },
    { id: 'r4', districtId: 'district-2', number: 4, label: 'Sample Lane', street: '', polygon: square(3), lastCheckIn: null },
    { id: 'r9', districtId: 'district-3', number: 1, label: 'Other District Road', street: '', polygon: square(8), lastCheckIn: null },
  ];
}

const base = { startMinute: 240, endMinute: 480, startDate: '2026-12-01', endDate: null, status: 'active' as const };

export function fixtureAssignments(): Assignment[] {
  return [
    { id: 'a1', cleanerId: CLEANER_IDS[0], routeId: 'r1', daysOfWeek: [1, 2, 3, 4, 5], ...base },
    { id: 'a2', cleanerId: CLEANER_IDS[1], routeId: 'r2', daysOfWeek: [1, 2, 3, 4, 5], ...base },
    { id: 'a3', cleanerId: CLEANER_IDS[2], routeId: 'r3', daysOfWeek: [6, 7], ...base, startMinute: 780, endMinute: 960 },
    { id: 'a9', cleanerId: CLEANER_IDS[3], routeId: 'r9', daysOfWeek: [1, 2, 3, 4, 5], ...base },
  ];
}
