/** sweeper-mobile-check-in AC-20: which fixes may be sent. */
import { accuracyText, fixAgeText, fixProblem, MAX_CHECK_IN_ACCURACY_M, MAX_FIX_AGE_MS, type LocationFix } from '@/utils/location-fix';

const NOW = Date.parse('2026-12-06T20:10:00Z');
const fix = (patch: Partial<LocationFix> = {}): LocationFix => ({ lat: 10.3, lng: 123.89, accuracyM: 12, timestamp: NOW - 5_000, mocked: false, ...patch });

describe('fixProblem (AC-20)', () => {
  it('accepts 12 m and 5 s old', () => {
    expect(fixProblem(fix(), NOW)).toBeNull();
    expect(fixProblem(fix({ accuracyM: 50 }), NOW)).toBeNull();
  });

  it('low-accuracy above 50 m or unknown', () => {
    expect(MAX_CHECK_IN_ACCURACY_M).toBe(50);
    expect(fixProblem(fix({ accuracyM: 51 }), NOW)).toBe('low-accuracy');
    expect(fixProblem(fix({ accuracyM: null }), NOW)).toBe('low-accuracy');
    expect(fixProblem(fix({ accuracyM: 0 }), NOW)).toBe('low-accuracy');
  });

  it('stale after 30 s', () => {
    expect(MAX_FIX_AGE_MS).toBe(30_000);
    expect(fixProblem(fix({ timestamp: NOW - 30_000 }), NOW)).toBeNull();
    expect(fixProblem(fix({ timestamp: NOW - 30_001 }), NOW)).toBe('stale');
  });

  it('mocked always blocks', () => {
    expect(fixProblem(fix({ mocked: true }), NOW)).toBe('mocked');
  });

  it('readout text', () => {
    expect(accuracyText(12)).toBe('Accuracy ± 12 m');
    expect(accuracyText(12.2)).toBe('Accuracy ± 13 m');
    expect(accuracyText(null)).toBe('Accuracy unknown');
    expect(fixAgeText(fix(), NOW)).toBe('Fix 5 s old');
  });
});
