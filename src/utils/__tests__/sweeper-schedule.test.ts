/** sweeper-mobile-check-in AC-14, AC-15: Manila shift math and status on the phone. Fixed instants only. */
import type { Assignment } from '@/services/sweepers';
import {
  CHECK_IN_EARLY_MINUTES,
  checkInWindow,
  currentOccurrence,
  formatAssignmentShift,
  formatManilaDate,
  formatManilaTime,
  formatOccurrence,
  formatShift,
  manilaToday,
  MANILA_OFFSET_MINUTES,
  occurrenceOn,
  routeStatus,
  routeStatusText,
} from '@/utils/sweeper-schedule';

const A: Assignment = {
  id: 'a-1',
  cleanerId: 'c-1',
  routeId: 'r-1',
  daysOfWeek: [1, 2, 3, 4, 5],
  startMinute: 240,
  endMinute: 480,
  startDate: '2026-12-07',
  endDate: null,
  status: 'active',
};
const at = (iso: string) => new Date(iso);
const MON_0400 = at('2026-12-06T20:00:00Z');
const MON_0800 = at('2026-12-07T00:00:00Z');
const MON_0345 = at('2026-12-06T19:45:00Z');
const SAT_0400 = at('2026-12-11T20:00:00Z');

function runScheduleChecks() {
  expect(currentOccurrence(A, MON_0400)?.date).toBe('2026-12-07');
  expect(currentOccurrence(A, MON_0800)).toBeNull();
  expect(currentOccurrence(A, MON_0345)).toBeNull();
  expect(currentOccurrence(A, MON_0345, CHECK_IN_EARLY_MINUTES)?.date).toBe('2026-12-07');
  expect(currentOccurrence(A, SAT_0400)).toBeNull();
  const allDay = { ...A, startMinute: 0, endMinute: 1440 };
  expect(currentOccurrence(allDay, at('2026-12-07T15:59:59Z'))?.date).toBe('2026-12-07');
  const route = { id: 'r-1', lastCheckIn: { checkInId: 'x', assignmentId: 'a-1', occurrenceDate: '2026-12-04', at: '2026-12-03T20:12:00.000Z', rating: 4 } };
  expect(routeStatusText(routeStatus(route, [A], at('2026-12-06T21:00:00Z')))).toBe('Awaiting check-in');
}

describe('mobile sweeper-schedule (AC-15)', () => {
  it('uses the fixed Manila offset and the 15-minute early window', () => {
    expect(MANILA_OFFSET_MINUTES).toBe(480);
    expect(CHECK_IN_EARLY_MINUTES).toBe(15);
    expect(manilaToday(MON_0400)).toBe('2026-12-07');
  });

  it('Mon 04:00 in, 08:00 out; 03:45 open for check-in only; Saturday out; all day to 23:59:59; yesterday awaits', () => {
    runScheduleChecks();
    const occ = currentOccurrence(A, MON_0400);
    expect(occ?.start.toISOString()).toBe('2026-12-06T20:00:00.000Z');
    expect(occ?.end.toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });

  it('gives the same answers with the phone in another time zone', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      runScheduleChecks();
      expect(formatManilaTime('2026-12-06T20:12:00.000Z')).toBe('4:12 AM');
    } finally {
      process.env.TZ = tz;
    }
  });

  it('respects the date range and status', () => {
    expect(occurrenceOn(A, '2026-12-04')).toBeNull();
    expect(occurrenceOn({ ...A, endDate: '2026-12-08' }, '2026-12-09')).toBeNull();
    expect(occurrenceOn({ ...A, status: 'ended' }, '2026-12-07')).toBeNull();
    expect(checkInWindow(A, MON_0345)?.date).toBe('2026-12-07');
    expect(checkInWindow(A, MON_0800)).toBeNull();
  });
});

describe('route status (AC-14, street-sweepers-v2 D3)', () => {
  const route = { id: 'r-1', lastCheckIn: null };
  const checkIn = (occurrenceDate: string, assignmentId = 'a-1') => ({
    checkInId: 'x',
    assignmentId,
    occurrenceDate,
    at: '2026-12-06T20:12:00.000Z',
    rating: 4,
  });
  const MON_0410 = at('2026-12-06T20:10:00Z');

  it('unassigned, off shift, awaiting check-in and checked in', () => {
    expect(routeStatusText(routeStatus(route, [], MON_0410))).toBe('Unassigned');
    expect(routeStatusText(routeStatus(route, [{ ...A, status: 'ended' }], MON_0410))).toBe('Unassigned');
    expect(routeStatusText(routeStatus(route, [A], at('2026-12-07T02:00:00Z')))).toBe('Off shift');
    expect(routeStatusText(routeStatus(route, [A], MON_0410))).toBe('Awaiting check-in');
    expect(routeStatusText(routeStatus({ ...route, lastCheckIn: checkIn('2026-12-07', 'other') }, [A], MON_0410))).toBe('Awaiting check-in');
    expect(routeStatusText(routeStatus({ ...route, lastCheckIn: checkIn('2026-12-07') }, [A], MON_0410))).toBe('Checked in 4:12 AM');
  });

  it('a check-in stops counting when its occurrence ends', () => {
    const r = { ...route, lastCheckIn: checkIn('2026-12-07') };
    expect(routeStatus(r, [A], at('2026-12-06T23:59:00Z')).kind).toBe('checked-in');
    expect(routeStatus(r, [A], MON_0800).kind).toBe('off-shift');
  });
});

describe('formatting', () => {
  it('shifts, dates and occurrences', () => {
    expect(formatShift(240, 480)).toBe('4:00–8:00 AM');
    expect(formatShift(0, 1440)).toBe('All day');
    expect(formatAssignmentShift(A)).toBe('Mon–Fri · 4:00–8:00 AM');
    expect(formatManilaDate('2026-12-07')).toBe('Mon 7 Dec 2026');
    expect(formatOccurrence({ date: '2026-12-07', start: '2026-12-06T20:00:00.000Z', end: '2026-12-07T00:00:00.000Z' })).toBe(
      'Mon 7 Dec 2026 · 4:00–8:00 AM',
    );
    expect(formatOccurrence({ date: '2026-12-07', start: '2026-12-06T16:00:00.000Z', end: '2026-12-07T16:00:00.000Z' })).toBe(
      'Mon 7 Dec 2026 · All day',
    );
  });
});
