import {
  daysFrom,
  daysSinceExpiry,
  formatDisplayDate,
  formatManilaToday,
  formatTime,
  manilaDate,
  parseIsoDate,
} from '@/utils/dates';

describe('dates', () => {
  it('parses strict YYYY-MM-DD only', () => {
    expect(parseIsoDate('2027-11-24')).toEqual({ year: 2027, month: 11, day: 24 });
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('24/11/2027')).toBeNull();
  });

  it('formats MMM D, YYYY (as in the mock)', () => {
    expect(formatDisplayDate('2027-11-24')).toBe('Nov 24, 2027');
    expect(formatDisplayDate('2026-10-05')).toBe('Oct 5, 2026');
    expect(formatDisplayDate('bad')).toBeNull();
  });

  it('"today" is the Manila calendar date', () => {
    // 16:30 UTC on Nov 25 is already Nov 26 in Manila (UTC+8).
    expect(manilaDate(new Date('2026-11-25T16:30:00Z'))).toEqual({ year: 2026, month: 11, day: 26 });
    expect(formatManilaToday(new Date('2026-11-25T15:59:00Z'))).toBe('Nov 25, 2026');
    expect(formatManilaToday(new Date('2026-11-25T16:00:00Z'))).toBe('Nov 26, 2026');
  });

  it('counts days since expiry in Manila (the expiry day itself is 0)', () => {
    // The mock's example: expired Oct 15, 2026, checked Nov 25 → 41 days.
    expect(daysSinceExpiry('2026-10-15', new Date('2026-11-25T03:00:00Z'))).toBe(41);
    expect(daysSinceExpiry('2026-11-24', new Date('2026-11-25T03:00:00Z'))).toBe(1);
    expect(daysSinceExpiry('2026-11-25', new Date('2026-11-25T03:00:00Z'))).toBe(0);
    expect(daysSinceExpiry('2026-11-25', new Date('2026-11-25T16:00:00Z'))).toBe(1);
    expect(daysSinceExpiry('2027-01-01', new Date('2026-11-25T03:00:00Z'))).toBe(0);
    expect(daysSinceExpiry('nope', new Date())).toBeNull();
    expect(daysFrom('2026-11-27', { year: 2026, month: 11, day: 25 })).toBe(2);
  });

  it('formats a local time of day', () => {
    const at = (h: number, m: number) => new Date(2026, 10, 25, h, m).toISOString();
    expect(formatTime(at(0, 5))).toBe('12:05 AM');
    expect(formatTime(at(9, 30))).toBe('9:30 AM');
    expect(formatTime(at(12, 0))).toBe('12:00 PM');
    expect(formatTime(at(19, 7))).toBe('7:07 PM');
    expect(formatTime('nope')).toBeNull();
  });
});
