/**
 * CI Location (ci-location-verification): pure helpers for the pin texts, the distance shown before
 * moving a pin, and whether a save may start.
 */
import type { CiLocationSource, CiPoint, CiVerification } from '@/services/ci-location';
import { fixProblem, MAX_CHECK_IN_ACCURACY_M, type LocationFix } from '@/utils/location-fix';

/** Largest GPS accuracy radius accepted for an on-site verification (the server's cap too). One number. */
export const CI_MAX_ACCURACY_M = MAX_CHECK_IN_ACCURACY_M;

/** Kept as a copy of the backend's `distanceMeters` (`lib/off-site.ts`): same radius, same formula. */
const EARTH_RADIUS_M = 6_371_008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: CiPoint, b: CiPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The stored pin format: "10.293400,123.901200" (6 decimals, no space). */
export function formatPin(lat: number, lng: number): string {
  return `${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** The displayed coordinates: "10.293400, 123.901200". */
export function coordsText(point: CiPoint): string {
  return `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
}

const PIN = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** "lat,lng" → a point, or null when malformed or out of range. */
export function parsePin(text: string | null | undefined): CiPoint | null {
  const match = typeof text === 'string' ? PIN.exec(text) : null;
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** "Move pin 420 m from the current location?" (whole metres; "less than 1 m" below 1). */
export function moveConfirmText(metres: number): string {
  const distance = metres < 1 ? 'less than 1 m' : `${Math.round(metres)} m`;
  return `Move pin ${distance} from the current location?`;
}

/** "Save location" without a pin, "Update location" with one. */
export function saveButtonLabel(location: CiPoint | null): 'Save location' | 'Update location' {
  return location === null ? 'Save location' : 'Update location';
}

/** Google Maps search link for a point (opens the Maps app on Android). */
export function mapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** "Waiting for a better GPS fix (±80 m)" (rounded up, so it never looks better than it is). */
export function waitingText(accuracyM: number | null | undefined): string {
  return typeof accuracyM === 'number' && Number.isFinite(accuracyM)
    ? `Waiting for a better GPS fix (±${Math.ceil(accuracyM)} m)`
    : 'Waiting for a better GPS fix';
}

export const CI_FIX_MESSAGES = {
  noFix: 'Waiting for a GPS fix',
  stale: 'Waiting for a new GPS fix',
  mocked: 'Turn off mock-location apps to verify a location.',
  noPhoto: 'Take a storefront photo first.',
  busy: 'Saving…',
} as const;

/** Why a fix cannot be used for CI Location, or null when it can (accuracy ≤ 50 m, not mocked, ≤ 30 s old). */
export function fixReason(fix: LocationFix | null, now: number): string | null {
  if (!fix) return CI_FIX_MESSAGES.noFix;
  const problem = fixProblem(fix, now);
  if (problem === 'mocked') return CI_FIX_MESSAGES.mocked;
  if (problem === 'low-accuracy') return waitingText(fix.accuracyM);
  if (problem === 'stale') return CI_FIX_MESSAGES.stale;
  return null;
}

export type CanSave = { ok: true } | { ok: false; reason: string };

/** Save / Update is enabled only with a ready fix, a photo, and nothing in flight. */
export function canSave({ fix, photo, busy, now }: { fix: LocationFix | null; photo: string | null; busy: boolean; now: number }): CanSave {
  if (busy) return { ok: false, reason: CI_FIX_MESSAGES.busy };
  const reason = fixReason(fix, now);
  if (reason) return { ok: false, reason };
  if (!photo) return { ok: false, reason: CI_FIX_MESSAGES.noPhoto };
  return { ok: true };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** An ISO timestamp as "14 Dec 2026" in Asia/Manila; null when invalid. */
export function verificationDate(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms + MANILA_OFFSET_MS);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Verified on site by Ana Cruz on 14 Dec 2026 · ±12 m". */
export function verificationText(v: CiVerification): string {
  const date = verificationDate(v.at);
  const by = v.byName.trim() || 'an inspector';
  return `Verified on site by ${by}${date ? ` on ${date}` : ''} · ±${Math.ceil(v.accuracyM)} m`;
}

export const NO_PIN_TEXT = 'No verified location yet';

/** The pin-status line of the vendor panel. */
export function pinStatusText(location: CiPoint | null, source: CiLocationSource, verification: CiVerification | null): string {
  if (!location) return NO_PIN_TEXT;
  if (source === 'on-site' && verification) return `${verificationText(verification)} · ${coordsText(location)}`;
  return `Set in portal · ${coordsText(location)}`;
}
