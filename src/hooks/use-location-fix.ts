/**
 * Foreground location for the check-in screen (plan M6). While `active` (the screen is focused) it
 * asks for permission, checks precise location and location services, then watches high-accuracy
 * fixes; the subscription is removed on blur or unmount. Also used by the CI Location tab
 * (ci-location-verification), only after its rationale (`explainCiLocationOnce`) and only for
 * inspectors; nowhere else, so vendor-only users are never asked. Coming back to the app (e.g. from
 * Settings) checks again.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { locationService, type LocationWatch } from '@/services';
import type { LocationFix } from '@/utils/location-fix';

export type LocationState =
  | { kind: 'unsupported' }
  | { kind: 'checking' }
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'coarse' }
  | { kind: 'services-off' }
  | { kind: 'watching' }
  | { kind: 'error' };

export const LOCATION_MESSAGES = {
  denied: 'Location is off for CityPass Verifier. Allow location to check in.',
  coarse: 'Turn on precise location for CityPass Verifier.',
  servicesOff: 'Turn on location services to check in.',
  error: 'Your location could not be read. Try again.',
  checking: 'Checking location…',
} as const;

export type LocationFixState = {
  state: LocationState;
  /** The latest watched fix (kept across a blur; `fixProblem` rejects it once stale). */
  fix: LocationFix | null;
  /** Checks permission and services again, then watches. */
  retry(): void;
  openSettings(): void;
};

export function useLocationFix(active: boolean): LocationFixState {
  const [state, setState] = useState<LocationState>(() => (locationService.supported ? { kind: 'checking' } : { kind: 'unsupported' }));
  const [fix, setFix] = useState<LocationFix | null>(null);
  const [attempt, setAttempt] = useState(0);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!active || !locationService.supported) return;
    let cancelled = false;
    let watch: LocationWatch | null = null;
    (async () => {
      const permission = await locationService.requestPermission();
      if (cancelled) return;
      if (permission.status !== 'granted') {
        setState({ kind: 'denied', canAskAgain: permission.canAskAgain });
        return;
      }
      if (!permission.precise) {
        setState({ kind: 'coarse' });
        return;
      }
      if (!(await locationService.servicesEnabled())) {
        if (!cancelled) setState({ kind: 'services-off' });
        return;
      }
      if (cancelled) return;
      const subscription = await locationService.watch(
        (next) => {
          if (!cancelled) setFix(next);
        },
        () => {
          if (!cancelled) setState({ kind: 'error' });
        },
      );
      if (cancelled) {
        subscription.remove();
        return;
      }
      watch = subscription;
      setState({ kind: 'watching' });
    })().catch(() => {
      if (!cancelled) setState({ kind: 'error' });
    });
    return () => {
      cancelled = true;
      watch?.remove();
      watch = null;
    };
  }, [active, attempt]);

  // Back from Settings: check again when location was the problem.
  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (next) => {
      const kind = stateRef.current.kind;
      if (next === 'active' && (kind === 'denied' || kind === 'coarse' || kind === 'services-off' || kind === 'error')) {
        setState({ kind: 'checking' });
        setAttempt((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, [active]);

  const retry = useCallback(() => {
    setState({ kind: 'checking' });
    setAttempt((n) => n + 1);
  }, []);
  const openSettings = useCallback(() => void locationService.openSettings(), []);

  return { state, fix, retry, openSettings };
}
