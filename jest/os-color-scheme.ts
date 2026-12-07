/**
 * Controllable OS color scheme for tests. Use with:
 *   jest.mock('react-native/Libraries/Utilities/useColorScheme', () => require('<path>/jest/os-color-scheme').colorSchemeModule);
 * then `setOsColorScheme('dark')` inside `act` to simulate the OS setting changing.
 */
import { useSyncExternalStore } from 'react';

type Scheme = 'light' | 'dark' | null;

let current: Scheme = 'light';
const listeners = new Set<() => void>();

export function setOsColorScheme(next: Scheme) {
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const colorSchemeModule = {
  __esModule: true,
  default: function useColorScheme(): Scheme {
    return useSyncExternalStore(subscribe, () => current, () => current);
  },
};
