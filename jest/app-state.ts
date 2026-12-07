/**
 * TEST-ONLY: captures `AppState` "change" listeners so tests can simulate the app returning to the
 * foreground. Call `captureAppState()` in `beforeEach` (after `jest.restoreAllMocks` runs).
 */
import { act } from 'expo-router/testing-library';
import { AppState, type AppStateStatus, type NativeEventSubscription } from 'react-native';

const listeners = new Set<(state: AppStateStatus) => void>();

export function captureAppState(): void {
  listeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    const fn = listener as (state: AppStateStatus) => void;
    if (type === 'change') listeners.add(fn);
    return { remove: () => void listeners.delete(fn) } as NativeEventSubscription;
  });
}

/** Fires an AppState change (e.g. 'active' when the app returns to the foreground). */
export async function emitAppState(state: AppStateStatus): Promise<void> {
  await act(async () => {
    for (const l of [...listeners]) l(state);
  });
}
