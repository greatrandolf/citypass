import type { PermissionStatus } from 'expo-camera';

/** The parts of expo-camera's `PermissionResponse` the viewfinder needs. */
export type CameraPermissionInfo = { granted: boolean; status: `${PermissionStatus}`; canAskAgain: boolean };

/** What the viewfinder shows. */
export type CameraState = 'loading' | 'unavailable' | 'ask' | 'denied' | 'error' | 'ready';

/**
 * Derives the viewfinder state. `available` is null until known (web checks
 * `CameraView.isAvailableAsync()`; native is always true).
 */
export function cameraState(
  available: boolean | null,
  permission: CameraPermissionInfo | null,
  mountError: boolean,
): CameraState {
  if (available === false) return 'unavailable';
  if (available === null || !permission) return 'loading';
  if (permission.granted) return mountError ? 'error' : 'ready';
  return permission.status === 'undetermined' ? 'ask' : 'denied';
}
