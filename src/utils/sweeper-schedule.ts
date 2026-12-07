/**
 * Shift-schedule math and route status for the Street Sweepers module (street-sweepers-v2 D3, D8).
 * Asia/Manila is a fixed UTC+08:00 with no daylight saving: instants are shifted by a constant and
 * read with UTC getters only, so nothing depends on the phone's time zone. A copy of the portal's
 * `citypass-portal/src/utils/sweeper-schedule.ts` (no cross-project imports), trimmed to what the app
 * shows. Display only: the server clock decides whether a check-in is accepted (plan M5).
 */
import type { Assignment, IsoWeekday, SweeperRoute } from '@/services/sweepers';

/** A check-in opens this many minutes before a shift starts (the server's `CHECK_IN_EARLY_MINUTES`). */
export const CHECK_IN_EARLY_MINUTES = 15;

export const MANILA_OFFSET_MINUTES = 480;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export type ScheduleFields = Pick<Assignment, 'status' | 'daysOfWeek' | 'startMinute' | 'endMinute' | 'startDate' | 'endDate'>;
export type Occurrence = { date: string; start: Date; end: Date };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Days since 1970-01-01, or null for a malformed or impossible date. */
export function epochDay(date: string): number | null {
  const m = ISO_DATE.exec(date);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return Math.round(ms / DAY_MS);
}

export const isIsoDate = (date: string): boolean => epochDay(date) !== null;

function dateOfEpochDay(day: number): string {
  const d = new Date(day * DAY_MS);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(date: string, days: number): string {
  const day = epochDay(date);
  if (day === null) throw new RangeError(`Not a date: ${date}`);
  return dateOfEpochDay(day + days);
}

export function weekdayOf(date: string): IsoWeekday {
  const day = epochDay(date);
  if (day === null) throw new RangeError(`Not a date: ${date}`);
  // 1970-01-01 was a Thursday (ISO 4).
  return (((((day + 3) % 7) + 7) % 7) + 1) as IsoWeekday;
}

/** Manila calendar date, ISO weekday and minute of the day at `now`. */
export function manilaParts(now: Date): { date: string; weekday: IsoWeekday; minute: number } {
  const shifted = now.getTime() + MANILA_OFFSET_MINUTES * MINUTE_MS;
  const day = Math.floor(shifted / DAY_MS);
  const date = dateOfEpochDay(day);
  return { date, weekday: weekdayOf(date), minute: Math.floor((shifted - day * DAY_MS) / MINUTE_MS) };
}

export function manilaToday(now: Date): string {
  return manilaParts(now).date;
}

function manilaInstant(date: string, minute: number): Date {
  const day = epochDay(date);
  if (day === null) throw new RangeError(`Not a date: ${date}`);
  return new Date(day * DAY_MS + (minute - MANILA_OFFSET_MINUTES) * MINUTE_MS);
}

export function occurrenceOn(a: ScheduleFields, date: string): Occurrence | null {
  if (a.status !== 'active') return null;
  if (date < a.startDate) return null;
  if (a.endDate !== null && date > a.endDate) return null;
  if (!a.daysOfWeek.includes(weekdayOf(date))) return null;
  return { date, start: manilaInstant(date, a.startMinute), end: manilaInstant(date, a.endMinute) };
}

/** The occurrence in progress at `now` (`[start − earlyMinutes, end)`), today's first, or null. */
export function currentOccurrence(a: ScheduleFields, now: Date, earlyMinutes = 0): Occurrence | null {
  const today = manilaToday(now);
  const t = now.getTime();
  for (const date of [today, addDays(today, 1)]) {
    const occ = occurrenceOn(a, date);
    if (occ && occ.start.getTime() - earlyMinutes * MINUTE_MS <= t && t < occ.end.getTime()) return occ;
  }
  return null;
}

export type RouteStatusKind = 'unassigned' | 'off-shift' | 'awaiting-check-in' | 'checked-in';

export type RouteStatus = {
  kind: RouteStatusKind;
  /** The occurrence in progress (awaiting-check-in / checked-in). */
  occurrence?: Occurrence;
  /** The assignment of that occurrence. */
  assignmentId?: string;
  /** ISO time of the matching check-in (checked-in). */
  checkedInAt?: string;
};

/** The route's active assignments that still apply today or later. */
export function liveAssignments<A extends Pick<Assignment, 'routeId' | 'status' | 'endDate'>>(routeId: string, assignments: readonly A[], now: Date): A[] {
  const today = manilaToday(now);
  return assignments.filter((a) => a.routeId === routeId && a.status === 'active' && (a.endDate === null || a.endDate >= today));
}

/**
 * The status of a route at `now` (plan D3): unassigned → off-shift → awaiting-check-in →
 * checked-in. A check-in colours the route only for the occurrence it was made for (U4).
 */
export function routeStatus(route: Pick<SweeperRoute, 'id' | 'lastCheckIn'>, assignments: readonly Assignment[], now: Date): RouteStatus {
  const live = liveAssignments(route.id, assignments, now);
  if (live.length === 0) return { kind: 'unassigned' };
  for (const a of live) {
    const occurrence = currentOccurrence(a, now);
    if (!occurrence) continue;
    const c = route.lastCheckIn;
    if (c && c.assignmentId === a.id && c.occurrenceDate === occurrence.date) {
      return { kind: 'checked-in', occurrence, assignmentId: a.id, checkedInAt: c.at };
    }
    return { kind: 'awaiting-check-in', occurrence, assignmentId: a.id };
  }
  return { kind: 'off-shift' };
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** `[1..5]` → "Mon–Fri", all seven → "Every day", `[6, 7]` → "Sat–Sun", `[1, 3, 5]` → "Mon, Wed, Fri". */
export function formatDays(days: readonly number[]): string {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 0) return 'No days';
  const runs: number[][] = [];
  for (const d of sorted) {
    const run = runs[runs.length - 1];
    if (run && d === run[run.length - 1] + 1) run.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) => (r.length >= 3 ? `${DAY_SHORT[r[0] - 1]}–${DAY_SHORT[r[r.length - 1] - 1]}` : r.map((d) => DAY_SHORT[d - 1]).join(', ')))
    .join(', ');
}

function hourParts(minute: number): { h: number; m: string; period: 'AM' | 'PM' } {
  const total = ((minute % 1440) + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const period = h24 < 12 ? 'AM' : 'PM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return { h, m: String(total % 60).padStart(2, '0'), period };
}

/** End of the day (minute 1440, "24:00"). */
export const END_OF_DAY_LABEL = '12:00 midnight';
/** A 0–1440 shift. */
export const ALL_DAY_LABEL = 'All day';

/** 240 → "4:00 AM", 0 → "12:00 AM", 780 → "1:00 PM", 1440 (end of day) → "12:00 midnight". */
export function formatMinute(minute: number): string {
  if (minute === 1440) return END_OF_DAY_LABEL;
  const { h, m, period } = hourParts(minute);
  return `${h}:${m} ${period}`;
}

/** (240, 480) → "4:00–8:00 AM"; (480, 780) → "8:00 AM–1:00 PM"; (1200, 1440) → "8:00 PM–12:00 midnight"; (0, 1440) → "All day". */
export function formatShift(startMinute: number, endMinute: number): string {
  if (startMinute === 0 && endMinute === 1440) return ALL_DAY_LABEL;
  const s = hourParts(startMinute);
  const e = hourParts(endMinute);
  if (s.period === e.period && endMinute < 1440 && startMinute < endMinute) return `${s.h}:${s.m}–${e.h}:${e.m} ${e.period}`;
  return `${formatMinute(startMinute)}–${formatMinute(endMinute)}`;
}

/** An ISO instant as Manila clock time: "4:12 AM". */
export function formatManilaTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return formatMinute(manilaParts(new Date(t)).minute);
}

/** The status text shown next to every route (never colour alone, U4). */
export function routeStatusText(status: RouteStatus): string {
  switch (status.kind) {
    case 'unassigned':
      return 'Unassigned';
    case 'off-shift':
      return 'Off shift';
    case 'awaiting-check-in':
      return 'Awaiting check-in';
    case 'checked-in':
      return `Checked in ${status.checkedInAt ? formatManilaTime(status.checkedInAt) : ''}`.trim();
  }
}

/** "Mon–Fri · 4:00–8:00 AM": the days and hours of an assignment. */
export function formatAssignmentShift(a: Pick<Assignment, 'daysOfWeek' | 'startMinute' | 'endMinute'>): string {
  return `${formatDays(a.daysOfWeek)} · ${formatShift(a.startMinute, a.endMinute)}`;
}

/** "Mon 7 Dec 2026" for a Manila date `YYYY-MM-DD`. */
export function formatManilaDate(date: string): string {
  const day = epochDay(date);
  if (day === null) return date;
  const [y, m, d] = date.split('-').map(Number);
  return `${DAY_SHORT[weekdayOf(date) - 1]} ${d} ${MONTH_SHORT[m - 1]} ${y}`;
}

/**
 * The shift of a check-in response: "Mon 7 Dec 2026 · 4:00–8:00 AM". `start` / `end` are ISO
 * instants; an end at the next Manila midnight reads as "12:00 midnight".
 */
export function formatOccurrence(o: { date: string; start: string; end: string }): string {
  const start = Date.parse(o.start);
  const end = Date.parse(o.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return formatManilaDate(o.date);
  const s = manilaParts(new Date(start));
  const e = manilaParts(new Date(end));
  const endMinute = e.date > s.date && e.minute === 0 ? 1440 : e.minute;
  return `${formatManilaDate(o.date)} · ${formatShift(s.minute, endMinute)}`;
}

/** The check-in window `[start − 15 min, end)` of an assignment in progress at `now`, or null. */
export function checkInWindow(a: Assignment, now: Date): Occurrence | null {
  return currentOccurrence(a, now, CHECK_IN_EARLY_MINUTES);
}
