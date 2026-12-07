/** Web camera helpers. `CameraView.isAvailableAsync()` exists on web only (SDK 58 docs). */
import { CameraView } from 'expo-camera';

/** False when the browser reports no camera (desktop without a webcam). Called from effects only. */
export async function isCameraAvailable(): Promise<boolean> {
  try {
    return await CameraView.isAvailableAsync();
  } catch {
    return false;
  }
}

/** Browsers have no app settings page; the screen shows instructions instead. */
export const CAN_OPEN_SETTINGS = false;

export async function openAppSettings(): Promise<void> {
  // No-op on web.
}
