import { useSyncExternalStore } from 'react';
import { useColorScheme as useOSColorScheme } from 'react-native';

import type { ResolvedScheme } from './use-color-scheme';

const noopSubscribe = () => () => {};

/**
 * To support server rendering, the scheme is re-calculated on the client: the server snapshot (and
 * the hydration pass) report "not hydrated", so both render 'light'; after that the OS setting applies.
 */
export function useColorScheme(): ResolvedScheme {
  const hasHydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const os = useOSColorScheme();
  return hasHydrated && os === 'dark' ? 'dark' : 'light';
}
