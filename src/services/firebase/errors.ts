/**
 * Maps Firebase SDK errors (Auth `auth/*`, Functions `functions/*`, Storage `storage/*`) to the
 * app's `AuthError` / `ScanError`. Raw Firebase messages are never shown to users.
 */
import { AuthError } from '@/services/auth';
import { ScanError } from '@/services/scans';

/** The `code` of a FirebaseError-like value, or null. */
export function firebaseCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code;
  return null;
}

/** Callable error code without the `functions/` prefix (the SDK adds it; some paths omit it). */
export function functionsCode(error: unknown): string | null {
  const code = firebaseCode(error);
  return code ? code.replace(/^functions\//, '') : null;
}

export function isPermissionDenied(error: unknown): boolean {
  const code = functionsCode(error);
  return code === 'permission-denied' || code === 'unauthenticated';
}

/**
 * The server could not be reached (Firestore `unavailable` or a timeout, or an Auth network
 * failure), as opposed to a refusal such as `permission-denied` or `unauthenticated`.
 */
export function isConnectionError(error: unknown): boolean {
  const code = functionsCode(error);
  return code === 'unavailable' || code === 'deadline-exceeded' || code === 'auth/network-request-failed';
}

const INVALID_CREDENTIAL_CODES = new Set([
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/user-disabled',
]);

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  const code = firebaseCode(error);
  if (code && INVALID_CREDENTIAL_CODES.has(code)) return new AuthError('invalid-credentials');
  if (code === 'auth/too-many-requests') return new AuthError('too-many-requests');
  if (code === 'auth/network-request-failed' || code === 'functions/unavailable') return new AuthError('network');
  return new AuthError('unknown');
}

/** `details.reason` values of `recordScanAction` for a photo the server refused. */
const REPORT_PHOTO_REASONS = new Set(['report-photo-invalid', 'report-photo-missing']);

/** `details.reason` of a callable error (e.g. `outside-route`), or null. */
export function detailsReason(error: unknown): string | null {
  if (!error || typeof error !== 'object' || !('details' in error)) return null;
  const details = error.details;
  if (!details || typeof details !== 'object' || !('reason' in details)) return null;
  return typeof details.reason === 'string' ? details.reason : null;
}

/**
 * Callable failures. `permission-denied` on `recordScanAction` means "not your scan", so `context`
 * tells the two apart from a revoked account. `action-photo` is a report sent with its photo: a
 * refused photo (`failed-precondition` with a report-photo reason, or `invalid-argument`) is
 * `photo-rejected`, and a connection or server failure is `upload` (retry).
 */
export function toScanError(error: unknown, context: 'check' | 'action' | 'action-photo' = 'check'): ScanError {
  if (error instanceof ScanError) return error;
  const code = functionsCode(error);
  if (code === 'unauthenticated') return new ScanError('not-authorized');
  if (code === 'permission-denied') return new ScanError(context === 'check' ? 'not-authorized' : 'not-owner');
  if (context === 'action-photo') {
    if (code === 'failed-precondition' && REPORT_PHOTO_REASONS.has(detailsReason(error) ?? '')) {
      return new ScanError('photo-rejected');
    }
    if (code === 'invalid-argument') return new ScanError('photo-rejected');
    if (code !== 'failed-precondition' && code !== 'not-found') return new ScanError('upload');
  }
  switch (code) {
    case 'invalid-argument':
      return new ScanError('invalid-id');
    case 'failed-precondition':
      return new ScanError('already-recorded');
    case 'not-found':
      return new ScanError('not-found');
    default:
      // Network, timeouts and server errors: the registry could not answer.
      return new ScanError('network');
  }
}
