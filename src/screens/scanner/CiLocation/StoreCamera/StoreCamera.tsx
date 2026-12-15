import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@packages/ui/Button';
import { IconButton } from '@packages/ui/IconButton';

import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isCameraAvailable } from '@/services';
import { cameraState, type CameraState } from '@/utils/camera-state';

import { CameraMessage } from '../../Scanner/Viewfinder';
import { styles } from './styles';

export const STORE_CAMERA_HINT = 'Frame the storefront';

export type StoreCameraHandle = {
  /** Takes a photo into the app cache and resolves with its file URI, or null without a live camera. */
  takePicture: () => Promise<string | null>;
};

export type StoreCameraProps = {
  /** The full-screen camera is open (and the CI Location tab is focused). */
  visible: boolean;
  /** The shot under review, or null for the live camera. */
  review: string | null;
  /** A photo is being taken: the shutter is busy and Close is disabled. */
  taking: boolean;
  /** Shown over the live camera (e.g. `STORE_PHOTO_FAILED`); the shutter stays usable to try again. */
  error: string | null;
  ref?: Ref<StoreCameraHandle>;
  onShutter: () => void;
  /** Review: back to the live camera (the caller deletes the shot). */
  onRetake: () => void;
  /** Review: keep the shot. */
  onUsePhoto: () => void;
  /** Close (X) or Android back: no photo (the caller deletes an unused shot). */
  onClose: () => void;
};

/**
 * CI Location's full-screen storefront camera (ci-location-verification Addendum A): a core `Modal`
 * over the header and tab bar with the live rear camera, a round centred shutter and a close
 * button, then a full-screen review with "Retake" and "Use photo". The camera preview is mounted
 * only while the live view shows (never during review or while hidden), so it is the only preview
 * running: CI Location unmounts its QR viewfinder whenever a vendor is shown.
 */
export function StoreCamera({ visible, review, taking, error, ref, onShutter, onRetake, onUsePhoto, onClose }: StoreCameraProps) {
  const theme = useTheme();
  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      testID="ci-camera-modal">
      <View style={[styles.root, { backgroundColor: theme.viewfinderBase }]}>
        {review ? (
          <Review uri={review} onRetake={onRetake} onUsePhoto={onUsePhoto} onClose={onClose} />
        ) : (
          <LiveCamera ref={ref} taking={taking} error={error} onShutter={onShutter} onClose={onClose} />
        )}
      </View>
    </Modal>
  );
}

type LiveCameraProps = Pick<StoreCameraProps, 'ref' | 'taking' | 'error' | 'onShutter' | 'onClose'>;

/** Remounted for every live view (open, Retake), so the shutter always waits for a fresh `onCameraReady`. */
function LiveCamera({ ref, taking, error, onShutter, onClose }: LiveCameraProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mountError, setMountError] = useState(false);
  const [ready, setReady] = useState(false);
  // Bumped by "Try again" to remount the camera after a mount error.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void isCameraAvailable().then((ok) => {
      if (alive) setAvailable(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      async takePicture() {
        // Same options as the Viewfinder's photo mode; the preview is never paused (SDK 58 docs).
        const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
        return photo?.uri ?? null;
      },
    }),
    [],
  );

  const state: CameraState = cameraState(available, permission, mountError);
  const live = state === 'ready';
  const shutterDisabled = !live || !ready || taking;

  return (
    <View style={styles.root} testID="ci-camera-full">
      {live ? (
        <CameraView
          key={attempt}
          ref={camera}
          testID="camera"
          style={styles.fill}
          facing="back"
          onCameraReady={() => setReady(true)}
          onMountError={() => {
            setReady(false);
            setMountError(true);
          }}
          accessibilityLabel="Camera preview"
        />
      ) : (
        <View style={styles.message}>
          <CameraMessage
            state={state}
            canAskAgain={permission?.canAskAgain ?? false}
            onAllow={() => void requestPermission()}
            onRetry={() => {
              setMountError(false);
              setAttempt((n) => n + 1);
            }}
          />
        </View>
      )}

      <TopBar onClose={onClose} closeDisabled={taking}>
        <Text
          pointerEvents="none"
          style={[Typography.labelSm, styles.pill, { backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }]}>
          {STORE_CAMERA_HINT}
        </Text>
      </TopBar>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.lg, paddingLeft: insets.left, paddingRight: insets.right }]}>
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[Typography.bodyMd, styles.errorPill, { backgroundColor: theme.errorContainer, color: theme.onErrorContainer }]}
            testID="ci-camera-error">
            {error}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled: shutterDisabled, busy: taking }}
          disabled={shutterDisabled}
          onPress={onShutter}
          style={({ pressed }) => [
            styles.shutter,
            { borderColor: theme.onViewfinder },
            !live || (!ready && !taking) ? styles.shutterDisabled : null,
            pressed ? styles.shutterPressed : null,
          ]}
          testID="ci-shutter">
          <View style={[styles.shutterInner, { backgroundColor: taking ? theme.scrim : theme.onViewfinder }]}>
            {taking ? <ActivityIndicator color={theme.onViewfinder} /> : null}
          </View>
        </Pressable>
      </View>
    </View>
  );
}

type ReviewProps = { uri: string; onRetake: () => void; onUsePhoto: () => void; onClose: () => void };

function Review({ uri, onRetake, onUsePhoto, onClose }: ReviewProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root} testID="ci-photo-review">
      <Image
        source={{ uri }}
        style={styles.fill}
        contentFit="contain"
        accessibilityLabel="Storefront photo to review"
        testID="ci-review-photo"
      />
      <TopBar onClose={onClose} closeDisabled={false} />
      <View
        style={[
          styles.reviewBar,
          { paddingBottom: insets.bottom + Spacing.lg, paddingLeft: insets.left + Spacing.md, paddingRight: insets.right + Spacing.md },
        ]}>
        <Button label="Retake" icon="camera" variant="header" onPress={onRetake} style={styles.reviewAction} testID="ci-review-retake" />
        <Button label="Use photo" icon="check" variant="primary" onPress={onUsePhoto} style={styles.reviewAction} testID="ci-use-photo" />
      </View>
    </View>
  );
}

function TopBar({ onClose, closeDisabled, children }: { onClose: () => void; closeDisabled: boolean; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm, paddingLeft: insets.left + Spacing.md, paddingRight: insets.right + Spacing.md }]}>
      <IconButton
        icon="close"
        label="Close camera"
        variant="header"
        disabled={closeDisabled}
        onPress={onClose}
        style={styles.close}
        testID="ci-camera-close"
      />
      <View pointerEvents="none" style={styles.topCenter}>
        {children}
      </View>
      {/* Balances the close button so the hint stays centred. */}
      <View style={styles.topSpacer} />
    </View>
  );
}
