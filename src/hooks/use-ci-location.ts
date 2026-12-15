/**
 * CI Location flow state (ci-location-verification): look up the vendor of a scanned QR, then save
 * or update its verified pin. One call at a time (in-flight guard); nothing is queued or retried on
 * its own, and results arriving after unmount are dropped. An unauthorized account is signed out
 * with the not-authorized message (same as `usePassCheck`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import {
  AUTH_ERROR_MESSAGES,
  CI_LOCATION_ERROR_MESSAGES,
  CiLocationError,
  ciLocationService,
  type CiLocation,
  type CiSaveResult,
} from '@/services';
import { formatPin, waitingText } from '@/utils/ci-location';

export type CiFlow =
  | { kind: 'scan' }
  | { kind: 'looking-up'; token: string }
  /** The lookup was refused (deactivated, replaced card, unknown QR…): only "Scan another vendor". */
  | { kind: 'refused'; token: string; message: string }
  /** The lookup got no answer (no connection) or a server error: "Try again" repeats it with `token`. */
  | { kind: 'lookup-failed'; token: string; message: string }
  | { kind: 'vendor'; token: string; data: CiLocation };

export type CiSaveFix = { lat: number; lng: number; accuracyM: number };

export const CI_SAVED_MESSAGES = { saved: 'Location saved', updated: 'Location updated' } as const;

/** A server error during the lookup (the `server` message is about saving). */
export const CI_LOOKUP_FAILED = 'Could not look up the vendor. Try again.';

export type CiLocationFlow = {
  flow: CiFlow;
  saving: boolean;
  /** The last save's failure message, or null. Inputs are kept so the user can retry. */
  error: string | null;
  /** Set after a successful save: "Location saved" or "Location updated". */
  saved: (typeof CI_SAVED_MESSAGES)[keyof typeof CI_SAVED_MESSAGES] | null;
  lookup(token: string): Promise<void>;
  /** Saves the shown vendor's pin; resolves true on success. Ignored while a call is in flight. */
  save(fix: CiSaveFix, photoUri: string): Promise<boolean>;
  clearError(): void;
  /** Back to the viewfinder. */
  reset(): void;
};

export function messageFor(error: CiLocationError, accuracyM?: number | null): string {
  if (error.code === 'accuracy-too-low') return waitingText(accuracyM);
  return CI_LOCATION_ERROR_MESSAGES[error.code];
}

export function useCiLocation(): CiLocationFlow {
  const { signOut } = useAuth();
  const [flow, setFlow] = useState<CiFlow>({ kind: 'scan' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<CiLocationFlow['saved']>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  // Bumped by reset: a call started before it no longer changes the screen.
  const run = useRef(0);
  const flowRef = useRef(flow);
  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const toCiError = (e: unknown) => (e instanceof CiLocationError ? e : new CiLocationError('network'));

  const lookup = useCallback(
    async (token: string) => {
      if (inFlight.current) return;
      inFlight.current = true;
      const mine = ++run.current;
      setError(null);
      setSaved(null);
      setFlow({ kind: 'looking-up', token });
      try {
        const data = await ciLocationService.lookup(token);
        if (mounted.current && mine === run.current) setFlow({ kind: 'vendor', token, data });
      } catch (e) {
        const err = toCiError(e);
        if (err.code === 'not-authorized') {
          await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
          return;
        }
        if (!mounted.current || mine !== run.current) return;
        if (err.code === 'network' || err.code === 'server') {
          setFlow({ kind: 'lookup-failed', token, message: err.code === 'server' ? CI_LOOKUP_FAILED : messageFor(err) });
          return;
        }
        setFlow({ kind: 'refused', token, message: messageFor(err) });
      } finally {
        inFlight.current = false;
      }
    },
    [signOut],
  );

  const save = useCallback(
    async (fix: CiSaveFix, photoUri: string) => {
      const current = flowRef.current;
      if (inFlight.current || current.kind !== 'vendor' || !mounted.current) return false;
      inFlight.current = true;
      const mine = run.current;
      const stale = () => !mounted.current || mine !== run.current;
      setSaving(true);
      setError(null);
      setSaved(null);
      const { token, data } = current;
      try {
        const result: CiSaveResult = await ciLocationService.save({
          token,
          lat: fix.lat,
          lng: fix.lng,
          accuracyM: fix.accuracyM,
          photoUri,
          expectedLocation: data.location ? formatPin(data.location.lat, data.location.lng) : null,
        });
        if (stale()) return false;
        setFlow({ kind: 'vendor', token, data: result });
        setSaved(data.location ? CI_SAVED_MESSAGES.updated : CI_SAVED_MESSAGES.saved);
        return true;
      } catch (e) {
        const err = toCiError(e);
        if (err.code === 'not-authorized') {
          await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
          return false;
        }
        if (stale()) return false;
        if (err.code === 'location-changed') {
          // Someone moved the pin meanwhile: show the new one and ask again.
          try {
            const fresh = await ciLocationService.lookup(token);
            if (!stale()) setFlow({ kind: 'vendor', token, data: fresh });
          } catch (reloadError) {
            const reload = toCiError(reloadError);
            if (reload.code === 'not-authorized') {
              await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
              return false;
            }
            if (!stale() && reload.code !== 'network' && reload.code !== 'server') setFlow({ kind: 'refused', token, message: messageFor(reload) });
          }
        }
        if (!stale()) setError(messageFor(err, fix.accuracyM));
        return false;
      } finally {
        inFlight.current = false;
        if (mounted.current) setSaving(false);
      }
    },
    [signOut],
  );

  const clearError = useCallback(() => setError(null), []);

  const reset = useCallback(() => {
    // A running call keeps the in-flight guard until it settles; its result is dropped (`run`).
    run.current += 1;
    setSaving(false);
    setError(null);
    setSaved(null);
    setFlow({ kind: 'scan' });
  }, []);

  return { flow, saving, error, saved, lookup, save, clearError, reset };
}
