/**
 * TEST-ONLY `expo-camera` mock. `CameraView` renders a View that keeps every prop, so tests fire
 * `barcodeScanned` / `cameraReady` / `mountError` on it. Permission, availability and the photo
 * returned by `takePictureAsync` (via the ref) are controllable.
 */
import { useImperativeHandle, useSyncExternalStore, type Ref } from 'react';
import { View } from 'react-native';

type Permission = { granted: boolean; status: 'granted' | 'denied' | 'undetermined'; canAskAgain: boolean; expires: 'never' };

const GRANTED: Permission = { granted: true, status: 'granted', canAskAgain: true, expires: 'never' };

let permission: Permission | null = GRANTED;
/** What `requestPermission` resolves to. */
let onRequest: Permission = GRANTED;
let available = true;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const cameraControl = {
  setPermission(next: Partial<Permission> | null) {
    permission = next ? { ...GRANTED, ...next } : null;
    emit();
  },
  setRequestResult(next: Partial<Permission>) {
    onRequest = { ...GRANTED, ...next };
  },
  setAvailable(next: boolean) {
    available = next;
  },
  reset() {
    permission = GRANTED;
    onRequest = GRANTED;
    available = true;
    cameraControl.takePictureAsync.mockClear();
    emit();
  },
  /** What `CameraView#takePictureAsync` resolves to (override with mockResolvedValueOnce / mockRejectedValueOnce). */
  takePictureAsync: jest.fn(async (_options?: object) => ({ uri: 'file:///cache/Camera/test-photo.jpg', width: 1200, height: 1600 })),
  requestPermission: jest.fn(async () => {
    permission = onRequest;
    emit();
    return onRequest;
  }),
};

function CameraView({ ref, ...props }: { ref?: Ref<{ takePictureAsync: typeof cameraControl.takePictureAsync }> }) {
  useImperativeHandle(ref, () => ({ takePictureAsync: cameraControl.takePictureAsync }), []);
  return <View {...props} />;
}
CameraView.isAvailableAsync = jest.fn(async () => available);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function useCameraPermissions() {
  const current = useSyncExternalStore(subscribe, () => permission, () => permission);
  return [current, cameraControl.requestPermission, async () => current] as const;
}

export const cameraModule = { __esModule: true, CameraView, useCameraPermissions };
