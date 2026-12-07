/**
 * Verifier activation and PIN callables (no sign-in needed), plus mapping of their errors to
 * `PinAuthError`. `auth.firebase.ts` uses the API; the Activate screen uses `ActivationService`.
 */
import { PinAuthError, type AccountRole } from '@/services/auth';
import type { CallFn } from '@/services/firebase/callables';
import type { CheckActivationDto, RedeemMobileDto } from '@/services/firebase/dto';
import { functionsCode } from '@/services/firebase/errors';

/** What the PIN step shows before enrolling. */
export type ActivationPreview = { name: string; email: string; roles: AccountRole[] };

export interface ActivationService {
  /** Rejects with `PinAuthError('activation-invalid' | 'network' | 'unknown')`. */
  check(token: string): Promise<ActivationPreview>;
}

export type ActivationApi = {
  checkActivation(token: string): Promise<CheckActivationDto>;
  redeemActivationMobile(req: { token: string; pin: string; deviceLabel?: string }): Promise<RedeemMobileDto>;
  signInWithPin(req: { deviceId: string; deviceSecret: string; pin: string }): Promise<{ customToken: string }>;
};

export function createActivationApi(call: CallFn): ActivationApi {
  return {
    checkActivation: (token) => call('checkActivation', { token }),
    redeemActivationMobile: (req) => call('redeemActivationMobile', req),
    signInWithPin: (req) => call('signInWithPin', req),
  };
}

function details(error: unknown): Record<string, unknown> {
  if (error && typeof error === 'object' && 'details' in error && error.details && typeof error.details === 'object') {
    return error.details as Record<string, unknown>;
  }
  return {};
}

/** Callable failures of the activation / PIN callables → `PinAuthError`. Raw server text is never shown. */
export function toPinAuthError(error: unknown): PinAuthError {
  if (error instanceof PinAuthError) return error;
  const code = functionsCode(error);
  const d = details(error);
  if (code === 'permission-denied' && d.reason === 'wrong-pin') {
    return new PinAuthError('wrong-pin', { attemptsLeft: typeof d.attemptsLeft === 'number' ? d.attemptsLeft : undefined });
  }
  if (code === 'failed-precondition') {
    if (d.reason === 'device-locked') return new PinAuthError('device-locked');
    if (d.reason === 'device-not-enrolled') return new PinAuthError('device-not-enrolled');
    if (d.reason === 'activation-invalid') return new PinAuthError('activation-invalid');
  }
  if (code === 'invalid-argument') {
    const pinRule = (d.fieldErrors as Record<string, unknown> | undefined)?.pin;
    // A malformed token (not a CityPass link) reads like any other unusable activation.
    return typeof pinRule === 'string' ? new PinAuthError('weak-pin', { message: pinRule }) : new PinAuthError('activation-invalid');
  }
  // The Functions SDK reports a failed fetch (offline) as `internal` (HTTP status 0).
  if (code === 'internal' || code === 'unavailable' || code === 'deadline-exceeded' || code === 'auth/network-request-failed') {
    return new PinAuthError('network');
  }
  return new PinAuthError('unknown');
}

export function createActivationService(api: ActivationApi): ActivationService {
  return {
    async check(token) {
      try {
        const { name, email, roles } = await api.checkActivation(token);
        return { name, email, roles };
      } catch (error) {
        throw toPinAuthError(error);
      }
    },
  };
}
