import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { CAMERA_MESSAGES } from '@/constants/camera-messages';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CAN_OPEN_SETTINGS, isCameraAvailable, openAppSettings } from '@/services';
import { cameraState, type CameraState } from '@/utils/camera-state';

import { styles } from './styles';

export type CheckInCameraProps = {
  /** False while the check-in screen is not focused: the camera is unmounted (one preview at a time). */
  active: boolean;
  /** Called with the photo's cache-file URI. The caller owns the file and deletes it. */
  onCaptured: (uri: string) => void;
};

/** Shown instead of the QR-scanning copy when the camera permission has not been asked yet. */
export const CHECK_IN_CAMERA_ASK = 'Allow camera access to take the check-in photo.';
export const PHOTO_FAILED = 'The photo could not be taken. Try again.';

/**
 * The check-in camera (plan M7): the back camera with no barcode scanning and a "Take photo" button.
 * `takePictureAsync({ quality: 0.8 })` without EXIF; nothing is saved to the gallery.
 */
export function CheckInCamera({ active, onCaptured }: CheckInCameraProps) {
  const theme = useTheme();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mountError, setMountError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    isCameraAvailable().then((ok) => {
      if (alive) setAvailable(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const state: CameraState = cameraState(available, permission, mountError);
  const showCamera = active && state === 'ready';

  const take = async () => {
    setTaking(true);
    setError(null);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (!photo?.uri) throw new Error('No photo');
      onCaptured(photo.uri);
    } catch {
      setError(PHOTO_FAILED);
    } finally {
      setTaking(false);
    }
  };

  const message =
    state === 'ask'
      ? CHECK_IN_CAMERA_ASK
      : state === 'denied'
        ? Platform.OS === 'web'
          ? CAMERA_MESSAGES.deniedWeb
          : CAMERA_MESSAGES.deniedNative
        : state === 'ready'
          ? null
          : CAMERA_MESSAGES[state];

  return (
    <View style={styles.root}>
      <View style={[styles.frame, { backgroundColor: theme.viewfinderBase, borderColor: theme.outlineVariant }]} testID="check-in-camera">
        {showCamera ? (
          <CameraView
            key={attempt}
            ref={camera}
            testID="camera"
            style={styles.fill}
            facing="back"
            onMountError={() => setMountError(true)}
            accessibilityLabel="Camera preview"
          />
        ) : null}
        {message ? (
          <View style={styles.message} testID={`check-in-camera-${state}`}>
            {state === 'loading' ? (
              <ActivityIndicator color={theme.onViewfinder} />
            ) : (
              <Icon name={state === 'ask' ? 'camera' : 'camera-off'} size={32} color={theme.onViewfinder} />
            )}
            <Text accessibilityLiveRegion="polite" style={[Typography.bodyMd, styles.messageText, { color: theme.onViewfinder }]}>
              {message}
            </Text>
            {state === 'ask' || (state === 'denied' && (permission?.canAskAgain ?? false) && Platform.OS !== 'web') ? (
              <Button label="Allow camera" icon="camera" variant="tonal" onPress={() => void requestPermission()} />
            ) : null}
            {state === 'denied' && CAN_OPEN_SETTINGS ? (
              <Button label="Open settings" icon="settings" variant="tonal" onPress={() => void openAppSettings()} />
            ) : null}
            {state === 'error' ? (
              <Button
                label="Try again"
                variant="tonal"
                onPress={() => {
                  setMountError(false);
                  setAttempt((n) => n + 1);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[Typography.bodyMd, { color: theme.error }]}>
          {error}
        </Text>
      ) : null}
      <Button
        label="Take photo"
        loadingLabel="Taking photo…"
        icon="camera"
        loading={taking}
        disabled={!showCamera}
        onPress={() => void take()}
        fullWidth
        testID="take-photo"
      />
    </View>
  );
}
