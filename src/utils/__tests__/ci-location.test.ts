/** ci-location-verification AC12, AC14, AC19: pure CI Location helpers. Synthetic data only. */
import {
  canSave,
  CI_FIX_MESSAGES,
  CI_MAX_ACCURACY_M,
  coordsText,
  distanceMeters,
  formatPin,
  mapsUrl,
  moveConfirmText,
  parsePin,
  pinStatusText,
  saveButtonLabel,
  verificationDate,
  verificationText,
  waitingText,
} from '@/utils/ci-location';
import type { LocationFix } from '@/utils/location-fix';

const NOW = 1_800_000_000_000;
const fix = (patch: Partial<LocationFix> = {}): LocationFix => ({
  lat: 10.2934,
  lng: 123.9012,
  accuracyM: 12,
  timestamp: NOW - 2000,
  mocked: false,
  ...patch,
});
const PHOTO = 'file:///cache/Camera/store.jpg';

describe('canSave (AC12)', () => {
  it('is true with a ready fix, a photo and nothing in flight; 50.0 m exactly is allowed', () => {
    expect(canSave({ fix: fix(), photo: PHOTO, busy: false, now: NOW })).toEqual({ ok: true });
    expect(canSave({ fix: fix({ accuracyM: 50 }), photo: PHOTO, busy: false, now: NOW })).toEqual({ ok: true });
    expect(canSave({ fix: fix({ timestamp: NOW - 30_000 }), photo: PHOTO, busy: false, now: NOW }).ok).toBe(true);
  });

  it.each<[string, LocationFix | null, string | null, boolean, string]>([
    ['no fix', null, PHOTO, false, CI_FIX_MESSAGES.noFix],
    ['accuracy null', fix({ accuracyM: null }), PHOTO, false, 'Waiting for a better GPS fix'],
    ['accuracy > 50', fix({ accuracyM: 50.1 }), PHOTO, false, 'Waiting for a better GPS fix (±51 m)'],
    ['accuracy 80', fix({ accuracyM: 80 }), PHOTO, false, 'Waiting for a better GPS fix (±80 m)'],
    ['a mocked fix', fix({ mocked: true }), PHOTO, false, CI_FIX_MESSAGES.mocked],
    ['a fix older than 30 s', fix({ timestamp: NOW - 30_001 }), PHOTO, false, CI_FIX_MESSAGES.stale],
    ['no photo', fix(), null, false, CI_FIX_MESSAGES.noPhoto],
    ['a save in flight', fix(), PHOTO, true, CI_FIX_MESSAGES.busy],
  ])('is false for %s', (_label, f, photo, busy, reason) => {
    expect(canSave({ fix: f, photo, busy, now: NOW })).toEqual({ ok: false, reason });
  });

  it('uses the one 50 m number', () => {
    expect(CI_MAX_ACCURACY_M).toBe(50);
  });
});

describe('distanceMeters and moveConfirmText (AC19)', () => {
  // Reference values from the backend's `distanceMeters` (lib/off-site.ts) on the same pairs.
  it.each([
    [{ lat: 10.2934, lng: 123.9012 }, { lat: 10.296178, lng: 123.90385 }, 423.64446661651505],
    [{ lat: 10.2934, lng: 123.9012 }, { lat: 10.2934, lng: 123.90121 }, 1.094054652760115],
    [{ lat: 10.3157, lng: 123.8854 }, { lat: 10.2453, lng: 123.8493 }, 8768.112338619494],
  ])('%o → %o matches the backend haversine within 0.5 m', (a, b, expected) => {
    expect(Math.abs(distanceMeters(a, b) - expected)).toBeLessThan(0.5);
  });

  it('rounds to whole metres and says "less than 1 m" below 1', () => {
    expect(moveConfirmText(419.98)).toBe('Move pin 420 m from the current location?');
    expect(moveConfirmText(1.49)).toBe('Move pin 1 m from the current location?');
    expect(moveConfirmText(1)).toBe('Move pin 1 m from the current location?');
    expect(moveConfirmText(0.99)).toBe('Move pin less than 1 m from the current location?');
    expect(moveConfirmText(0)).toBe('Move pin less than 1 m from the current location?');
  });
});

describe('pin texts and links (AC14)', () => {
  it('formats, parses and links a pin with 6 decimals', () => {
    expect(formatPin(10.2934, 123.9012)).toBe('10.293400,123.901200');
    expect(coordsText({ lat: 10.2934, lng: 123.9012 })).toBe('10.293400, 123.901200');
    expect(parsePin(' 10.2934 , 123.9012 ')).toEqual({ lat: 10.2934, lng: 123.9012 });
    expect(parsePin('here')).toBeNull();
    expect(parsePin('95,10')).toBeNull();
    expect(parsePin(null)).toBeNull();
    expect(mapsUrl(10.2934, 123.9012)).toBe('https://www.google.com/maps/search/?api=1&query=10.293400,123.901200');
  });

  it('labels the button by whether a pin exists', () => {
    expect(saveButtonLabel(null)).toBe('Save location');
    expect(saveButtonLabel({ lat: 10, lng: 123 })).toBe('Update location');
  });

  it('describes the pin status', () => {
    const v = { byName: 'Ana Cruz', at: '2026-12-13T17:30:00.000Z', accuracyM: 11.2 };
    expect(verificationDate(v.at)).toBe('14 Dec 2026');
    expect(verificationDate('nope')).toBeNull();
    expect(verificationText(v)).toBe('Verified on site by Ana Cruz on 14 Dec 2026 · ±12 m');
    expect(pinStatusText(null, null, null)).toBe('No verified location yet');
    expect(pinStatusText({ lat: 10.2934, lng: 123.9012 }, 'portal', null)).toBe('Set in portal · 10.293400, 123.901200');
    expect(pinStatusText({ lat: 10.2934, lng: 123.9012 }, 'on-site', v)).toBe(
      'Verified on site by Ana Cruz on 14 Dec 2026 · ±12 m · 10.293400, 123.901200',
    );
    expect(waitingText(80)).toBe('Waiting for a better GPS fix (±80 m)');
  });
});
