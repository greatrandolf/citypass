/** Native camera helpers. Web: `camera.web.ts`. */
import { Linking } from 'react-native';

/** Devices always have a camera; permission is checked separately. */
export async function isCameraAvailable(): Promise<boolean> {
  return true;
}

/** Whether the app can open its OS settings page (to re-enable a denied permission). */
export const CAN_OPEN_SETTINGS = true;

export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}
