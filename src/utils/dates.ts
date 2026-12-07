/**
 * Date helpers. Calendar dates are plain `YYYY-MM-DD` strings. Registry dates (expiry, "today")
 * use the Asia/Manila calendar (UTC+8, no daylight saving), the same rule as the backend.
 * Display formatting is deterministic (own month table, not Intl) so server and client match.
 */

export type IsoDateParts = { year: number; month: number; day: number };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Parses a strict `YYYY-MM-DD` string. Returns null for bad format or impossible dates. */
export function parseIsoDate(value: string): IsoDateParts | null {
  const match = ISO_DATE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** The calendar date in Asia/Manila at instant `now`. */
export function manilaDate(now: Date): IsoDateParts {
  const shifted = new Date(now.getTime() + MANILA_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

function dayNumber(parts: IsoDateParts): number {
  return Math.round(Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000);
}

/** Whole calendar days from `today` to `value`. Null if `value` is invalid. */
export function daysFrom(value: string, today: IsoDateParts): number | null {
  const target = parseIsoDate(value);
  if (!target) return null;
  return dayNumber(target) - dayNumber(today);
}

/** "Nov 26, 2026" (month, unpadded day, year). */
export function formatParts(parts: IsoDateParts): string {
  return `${MONTHS_SHORT[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

/** `YYYY-MM-DD` → "Nov 24, 2027"; null when invalid. */
export function formatDisplayDate(value: string): string | null {
  const parts = parseIsoDate(value);
  return parts ? formatParts(parts) : null;
}

/** Today's date in Manila for display ("Nov 26, 2026"). */
export function formatManilaToday(now: Date): string {
  return formatParts(manilaDate(now));
}

/** An ISO timestamp's local time of day, "7:05 PM"; null when invalid. */
export function formatTime(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** Days since `expiryDate` at instant `at` (Manila calendar); 0 or more. Null when invalid. */
export function daysSinceExpiry(expiryDate: string, at: Date): number | null {
  const days = daysFrom(expiryDate, manilaDate(at));
  return days === null ? null : Math.max(0, -days);
}
