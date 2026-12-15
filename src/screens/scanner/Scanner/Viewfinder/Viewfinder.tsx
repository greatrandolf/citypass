import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { CAMERA_MESSAGES } from '@/constants/camera-messages';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CAN_OPEN_SETTINGS, isCameraAvailable, openAppSettings } from '@/services';
import { formatManilaToday } from '@/utils/dates';

import { cameraState, type CameraState } from '@/utils/camera-state';
import { styles } from './styles';

export type ViewfinderProps = {
  /** False while the Scanner tab is not focused: the camera is unmounted (one preview at a time). */
  active: boolean;
  torch: boolean;
  /** A check is running: shows the "Checking…" overlay. */
  checking: boolean;
  /** A scanned QR is waiting for its printed ID: barcodes are ignored and a "QR scanned" pill shows. */
  paused?: boolean;
  /** Automatic card read: barcodes are ignored and the ID frame turns dashed. */
  cardGuide?: boolean;
  /**
   * Floats over the camera at the bottom of the card guide (with an inset) while `cardGuide` is on,
   * e.g. the card-read progress bar. Never touchable.
   */
  progress?: ReactNode;
  /**
   * `qr` (default, the Scanner tab): QR scanning with the whole-ID frame. `photo` (CI Location's
   * storefront photo): barcodes are ignored, no ID frame, and a "Point the camera at the storefront" pill.
   */
  mode?: ViewfinderMode;
  /** `takePicture()` for the card-capture step (the same, single camera preview). */
  ref?: Ref<ViewfinderHandle>;
  /** Called when the camera preview starts (true) or stops (false). */
  onRunningChange: (running: boolean) => void;
  onScan: (data: string) => void;
};

export type ViewfinderMode = 'qr' | 'photo';

export type ViewfinderHandle = {
  /** Takes a photo into the app cache and resolves with its file URI, or null without a camera. */
  takePicture: () => Promise<string | null>;
};

export const CARD_GUIDE_TEXT = 'Hold the front of the ID card inside the frame';
/** While scanning: hold the whole card, not just its QR, so its text can be read right away. */
export const SCAN_GUIDE_TEXT = 'Fit the whole ID card inside the frame';
/** Photo mode (CI Location): the storefront photo. */
export const STOREFRONT_GUIDE_TEXT = 'Point the camera at the storefront';

const BARCODE_SETTINGS = { barcodeTypes: ['qr' as const] };

export { CAMERA_MESSAGES } from '@/constants/camera-messages';

/** 2:3 viewfinder: the camera (only when focused and allowed), a primary tint, pills and the gold whole-ID frame. */
export function Viewfinder({
  active,
  torch,
  checking,
  paused: pausedProp = false,
  cardGuide = false,
  progress,
  mode = 'qr',
  ref,
  onRunningChange,
  onScan,
}: ViewfinderProps) {
  const theme = useTheme();
  const photoMode = mode === 'photo';
  const paused = pausedProp || cardGuide || photoMode;
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mountError, setMountError] = useState(false);
  // Bumped by "Try again" to remount the camera after a mount error.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    isCameraAvailable().then((ok) => {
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
        // The preview is never paused here (pausing breaks takePictureAsync on Android, SDK 58 docs).
        const photo = await camera.current?.takePictureAsync({ quality: 0.8 });
        return photo?.uri ?? null;
      },
    }),
    [],
  );

  const state: CameraState = cameraState(available, permission, mountError);
  const showCamera = active && state === 'ready';

  useEffect(() => {
    if (!showCamera) onRunningChange(false);
  }, [showCamera, onRunningChange]);

  const onBarcodeScanned = (result: BarcodeScanningResult) => {
    if (!checking && !paused && result.data) onScan(result.data);
  };

  return (
    <View
      style={[styles.frame, { backgroundColor: theme.viewfinderBase, borderColor: theme.outlineVariant }]}
      testID="viewfinder">
      {showCamera ? (
        <CameraView
          key={attempt}
          ref={camera}
          testID="camera"
          style={styles.fill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={BARCODE_SETTINGS}
          // Always set (results are ignored while checking/paused): expo-camera derives
          // `barcodeScannerEnabled` from it, and toggling that makes Android unbind and rebind the
          // camera, failing the card photo taken right after the QR is read.
          onBarcodeScanned={onBarcodeScanned}
          onCameraReady={() => onRunningChange(true)}
          onMountError={() => {
            setMountError(true);
            onRunningChange(false);
          }}
          accessibilityLabel="Camera preview"
        />
      ) : null}
      <View pointerEvents="none" style={[styles.fill, { backgroundColor: theme.viewfinderTint }]} />

      <View pointerEvents="none" style={styles.topBar}>
        <Text style={[Typography.labelSm, styles.pill, { backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }]}>
          {photoMode ? STOREFRONT_GUIDE_TEXT : cardGuide ? CARD_GUIDE_TEXT : paused ? 'QR scanned · enter the printed ID' : SCAN_GUIDE_TEXT}
        </Text>
      </View>

      <View style={styles.center}>
        {state === 'ready' ? (
          // Photo mode frames the whole storefront: no ID frame.
          photoMode ? null : (
            <View
              pointerEvents="none"
              style={[
                styles.idFrame,
                cardGuide && styles.idFrameReading,
                { borderColor: theme.headerAccent, backgroundColor: cardGuide ? undefined : theme.reticleFill },
              ]}
              testID={cardGuide ? 'card-guide' : 'id-frame'}>
              {cardGuide ? null : <Icon name="qr-code-scanner" size={32} color={theme.headerAccent} style={styles.qrHint} />}
              {cardGuide && progress ? (
                <View pointerEvents="none" style={styles.progressSlot} testID="card-guide-progress">
                  {progress}
                </View>
              ) : null}
            </View>
          )
        ) : (
          <CameraMessage state={state} onAllow={() => void requestPermission()} canAskAgain={permission?.canAskAgain ?? false} onRetry={() => {
            setMountError(false);
            setAttempt((n) => n + 1);
          }} />
        )}
      </View>

      <View pointerEvents="none" style={styles.bottomBar}>
        <Text
          style={[Typography.monoSm, styles.monoPill, { backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }]}>
          {`Online check · ${formatManilaToday(new Date())}`}
        </Text>
      </View>

      {checking ? (
        <View
          style={[styles.fill, styles.overlay, { backgroundColor: theme.scrim }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking"
          accessibilityLiveRegion="polite"
          accessibilityState={{ busy: true }}
          testID="checking-overlay">
          <ActivityIndicator color={theme.onViewfinder} size="large" />
          <Text style={[Typography.titleMd, { color: theme.onViewfinder }]}>Checking…</Text>
        </View>
      ) : null}
    </View>
  );
}

export type CameraMessageProps = {
  state: Exclude<CameraState, 'ready'>;
  canAskAgain: boolean;
  onAllow: () => void;
  onRetry: () => void;
};

/** The camera's not-ready states (loading, ask, denied, unavailable, error) over a dark background. Also used by CI Location's full-screen store camera. */
export function CameraMessage({ state, canAskAgain, onAllow, onRetry }: CameraMessageProps) {
  const theme = useTheme();
  const text =
    state === 'denied' ? (Platform.OS === 'web' ? CAMERA_MESSAGES.deniedWeb : CAMERA_MESSAGES.deniedNative) : CAMERA_MESSAGES[state];
  return (
    <View style={styles.message} testID={`camera-${state}`}>
      {state === 'loading' ? (
        <ActivityIndicator color={theme.onViewfinder} />
      ) : (
        <Icon name={state === 'ask' ? 'camera' : 'camera-off'} size={32} color={theme.onViewfinder} />
      )}
      <Text accessibilityLiveRegion="polite" style={[Typography.bodyMd, styles.messageText, { color: theme.onViewfinder }]}>
        {text}
      </Text>
      {state === 'ask' || (state === 'denied' && canAskAgain && Platform.OS !== 'web') ? (
        <Button label="Allow camera" icon="camera" variant="tonal" onPress={onAllow} />
      ) : null}
      {state === 'denied' && CAN_OPEN_SETTINGS ? (
        <Button label="Open settings" icon="settings" variant="tonal" onPress={() => void openAppSettings()} />
      ) : null}
      {state === 'error' ? <Button label="Try again" variant="tonal" onPress={onRetry} /> : null}
    </View>
  );
}
