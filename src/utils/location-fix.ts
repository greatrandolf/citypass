/**
 * Whether a GPS fix may be used for a check-in (plan M6). The server caps accuracy at 50 m too
 * (`MAX_CHECK_IN_ACCURACY_M`); the age and mock checks are the app's own.
 */

/** A watched position, as the app keeps it (no altitude, speed or heading). */
export type LocationFix = {
  lat: number;
  lng: number;
  /** Radius of uncertainty in metres; null when the platform does not report it. */
  accuracyM: number | null;
  /** When the fix was obtained (ms since epoch). */
  timestamp: number;
  /** Android reports a fix from a mock-location app. */
  mocked: boolean;
};

/** The server's cap (`MAX_CHECK_IN_ACCURACY_M` in the backend config). */
export const MAX_CHECK_IN_ACCURACY_M = 50;
/** A fix older than this is not sent. */
export const MAX_FIX_AGE_MS = 30_000;

export type FixProblem = 'low-accuracy' | 'stale' | 'mocked';

/** Why `fix` cannot be sent at `now` (ms), or null when it can. */
export function fixProblem(fix: LocationFix, now: number): FixProblem | null {
  if (fix.mocked) return 'mocked';
  if (fix.accuracyM === null || !Number.isFinite(fix.accuracyM) || fix.accuracyM <= 0 || fix.accuracyM > MAX_CHECK_IN_ACCURACY_M) {
    return 'low-accuracy';
  }
  if (now - fix.timestamp > MAX_FIX_AGE_MS) return 'stale';
  return null;
}

export const FIX_PROBLEM_MESSAGES: Record<FixProblem | 'waiting', string> = {
  waiting: 'Waiting for a GPS accuracy of 50 m or better',
  'low-accuracy': 'Waiting for a GPS accuracy of 50 m or better',
  stale: 'Waiting for a new GPS fix',
  mocked: 'Turn off mock-location apps to check in.',
};

/** "Accuracy ± 12 m" (rounded up, so it never looks better than it is). */
export function accuracyText(accuracyM: number | null): string {
  return accuracyM === null ? 'Accuracy unknown' : `Accuracy ± ${Math.ceil(accuracyM)} m`;
}

/** "Fix 5 s old". */
export function fixAgeText(fix: LocationFix, now: number): string {
  const seconds = Math.max(0, Math.round((now - fix.timestamp) / 1000));
  return `Fix ${seconds} s old`;
}
