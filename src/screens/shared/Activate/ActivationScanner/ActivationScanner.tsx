import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Icon } from '@packages/ui/Icon';

import { CAMERA_MESSAGES } from '@/constants/camera-messages';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CAN_OPEN_SETTINGS, isCameraAvailable, openAppSettings } from '@/services';
import { cameraState, type CameraState } from '@/utils/camera-state';

import { styles } from './styles';

const BARCODE_SETTINGS = { barcodeTypes: ['qr' as const] };

/** Activation-specific wording for the "ask" state; the other camera messages are the scanner's. */
export const ACTIVATION_CAMERA_ASK = 'Allow camera access to scan your activation QR code.';

export type ActivationScannerProps = {
  /** A check is running: scans are ignored and "Checking…" shows. */
  busy: boolean;
  onScan: (data: string) => void;
};

/** A QR-only camera preview with the same permission states as the Scanner tab. */
export function ActivationScanner({ busy, onScan }: ActivationScannerProps) {
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mountError, setMountError] = useState(false);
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

  const state: CameraState = cameraState(available, permission, mountError);
  const onBarcodeScanned = (result: BarcodeScanningResult) => {
    if (!busy && result.data) onScan(result.data);
  };

  return (
    <View style={[styles.frame, { backgroundColor: theme.viewfinderBase, borderColor: theme.outlineVariant }]} testID="activation-viewfinder">
      {state === 'ready' ? (
        <CameraView
          key={attempt}
          testID="activation-camera"
          style={styles.fill}
          facing="back"
          barcodeScannerSettings={BARCODE_SETTINGS}
          onBarcodeScanned={onBarcodeScanned}
          onMountError={() => setMountError(true)}
          accessibilityLabel="Camera preview"
        />
      ) : (
        <View style={styles.message} testID={`activation-camera-${state}`}>
          {state === 'loading' ? (
            <ActivityIndicator color={theme.onViewfinder} />
          ) : (
            <Icon name={state === 'ask' ? 'camera' : 'camera-off'} size={32} color={theme.onViewfinder} />
          )}
          <Text accessibilityLiveRegion="polite" style={[Typography.bodyMd, styles.messageText, { color: theme.onViewfinder }]}>
            {state === 'ask'
              ? ACTIVATION_CAMERA_ASK
              : state === 'denied'
                ? Platform.OS === 'web'
                  ? CAMERA_MESSAGES.deniedWeb
                  : CAMERA_MESSAGES.deniedNative
                : CAMERA_MESSAGES[state]}
          </Text>
          {state === 'ask' || (state === 'denied' && permission?.canAskAgain && Platform.OS !== 'web') ? (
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
      )}
      {state === 'ready' ? (
        <View pointerEvents="none" style={styles.center}>
          <View style={[styles.reticle, { borderColor: theme.headerAccent }]} />
        </View>
      ) : null}
      {busy ? (
        <View
          style={[styles.fill, styles.overlay, { backgroundColor: theme.scrim }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking"
          accessibilityState={{ busy: true }}
          testID="activation-checking">
          <ActivityIndicator color={theme.onViewfinder} size="large" />
          <Text style={[Typography.titleMd, { color: theme.onViewfinder }]}>Checking…</Text>
        </View>
      ) : null}
    </View>
  );
}
