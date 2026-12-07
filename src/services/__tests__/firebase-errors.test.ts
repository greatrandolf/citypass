import { AuthError, ScanError, SCAN_ERROR_MESSAGES } from '@/services';
import { functionsCode, isConnectionError, isPermissionDenied, toAuthError, toScanError } from '@/services/firebase/errors';

const fbError = (code: string) => Object.assign(new Error('raw firebase text'), { code });

describe('functionsCode / isPermissionDenied', () => {
  it('strips the functions/ prefix', () => {
    expect(functionsCode(fbError('functions/not-found'))).toBe('not-found');
    expect(functionsCode(fbError('not-found'))).toBe('not-found');
    expect(functionsCode(new Error('x'))).toBeNull();
  });

  it('treats unauthenticated and permission-denied as denied', () => {
    expect(isPermissionDenied(fbError('functions/permission-denied'))).toBe(true);
    expect(isPermissionDenied(fbError('functions/unauthenticated'))).toBe(true);
    expect(isPermissionDenied(fbError('functions/internal'))).toBe(false);
  });
});

describe('toAuthError', () => {
  it('keeps AuthErrors and never exposes raw Firebase text', () => {
    const own = new AuthError('network');
    expect(toAuthError(own)).toBe(own);
    expect(toAuthError(fbError('auth/user-disabled')).message).toBe('Incorrect email or password.');
    expect(toAuthError(fbError('auth/weird')).message).not.toContain('raw firebase text');
  });
});

describe('toScanError', () => {
  it.each([
    ['functions/unauthenticated', 'check', 'not-authorized'],
    ['functions/permission-denied', 'check', 'not-authorized'],
    ['functions/permission-denied', 'action', 'not-owner'],
    ['functions/unauthenticated', 'action', 'not-authorized'],
    ['functions/invalid-argument', 'check', 'invalid-id'],
    ['functions/failed-precondition', 'action', 'already-recorded'],
    ['functions/not-found', 'action', 'not-found'],
    ['functions/unavailable', 'check', 'network'],
    ['functions/internal', 'check', 'network'],
    ['functions/deadline-exceeded', 'check', 'network'],
  ] as const)('%s (%s) → %s', (code, context, expected) => {
    const error = toScanError(fbError(code), context);
    expect(error).toBeInstanceOf(ScanError);
    expect(error.code).toBe(expected);
    expect(error.message).toBe(SCAN_ERROR_MESSAGES[expected]);
  });

  it('a report with a photo (scan-report-photo AC9): refused photo → photo-rejected, connection → upload', () => {
    const withReason = (reason: string) =>
      Object.assign(new Error('raw'), { code: 'functions/failed-precondition', details: { reason } });
    expect(toScanError(withReason('report-photo-invalid'), 'action-photo').code).toBe('photo-rejected');
    expect(toScanError(withReason('report-photo-missing'), 'action-photo').code).toBe('photo-rejected');
    expect(toScanError(withReason('something-else'), 'action-photo').code).toBe('already-recorded');
    expect(toScanError(fbError('functions/failed-precondition'), 'action-photo').code).toBe('already-recorded');
    // Without the photo context a report-photo reason is still "already recorded" (unchanged behaviour).
    expect(toScanError(withReason('report-photo-invalid'), 'action').code).toBe('already-recorded');
    expect(toScanError(fbError('functions/invalid-argument'), 'action-photo').code).toBe('photo-rejected');
    expect(toScanError(fbError('functions/unavailable'), 'action-photo').code).toBe('upload');
    expect(toScanError(new TypeError('Failed to fetch'), 'action-photo').code).toBe('upload');
    expect(toScanError(fbError('functions/not-found'), 'action-photo').code).toBe('not-found');
    expect(toScanError(fbError('functions/permission-denied'), 'action-photo').code).toBe('not-owner');
    expect(SCAN_ERROR_MESSAGES.upload).toBe('The photo did not upload. Check your connection and try again.');
    expect(SCAN_ERROR_MESSAGES['photo-rejected']).toBe('The photo could not be attached to this scan.');
  });

  it('a non-Firebase failure (offline fetch) is a network error', () => {
    expect(toScanError(new TypeError('Failed to fetch')).message).toBe(
      'Could not reach the registry. Check your connection and try again.',
    );
  });
});

describe('isConnectionError (sweeper board cache fallback)', () => {
  it('is true only when the server could not be reached', () => {
    expect(isConnectionError(fbError('unavailable'))).toBe(true);
    expect(isConnectionError(fbError('deadline-exceeded'))).toBe(true);
    expect(isConnectionError(fbError('auth/network-request-failed'))).toBe(true);
  });

  it('is false for refusals and unknown errors', () => {
    expect(isConnectionError(fbError('permission-denied'))).toBe(false);
    expect(isConnectionError(fbError('unauthenticated'))).toBe(false);
    expect(isConnectionError(fbError('functions/permission-denied'))).toBe(false);
    expect(isConnectionError(new Error('x'))).toBe(false);
  });
});
