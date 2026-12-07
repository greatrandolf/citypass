import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export const CARD_READING_TITLE = 'Reading the card…';
export const CARD_CHECKING_TITLE = 'Checking with records…';
export const CARD_UNREADABLE_TITLE = "Couldn't read the card";
export const CARD_UNREADABLE_MESSAGE = 'Hold the card flat inside the frame, in good light and without glare, then try again.';
/** Every photo was taken but on-device text recognition itself failed (not just unclear text). */
export const CARD_OCR_FAILED_MESSAGE = "This phone couldn't read text from the photos. Try again, or type the printed ID instead.";
export const TYPE_INSTEAD_LABEL = 'Type the printed ID instead';
/** Default message while the card is read. */
export const CARD_READING_MESSAGE = 'QR code found. The card is read on this phone; the photo is deleted right after.';
/** Shown in place of the message when a photo read another Vendor ID and the merge restarted. */
export const CARD_RESTART_NOTICE = 'A different Vendor ID was read. Reading the card again.';

export type CardCaptureProps = {
  /** Photos are being taken and read automatically. */
  reading: boolean;
  /** The card was read and the check is running. */
  checking: boolean;
  /** Set after the automatic reads failed (or the check could not run): why, shown with Try again. */
  error: string | null;
  /** Repeats the automatic capture and check. */
  onRetry: () => void;
  /** Discards the scanned QR and resumes QR scanning. */
  onCancel: () => void;
  onTypeInstead: () => void;
  /** Replaces the default message while reading, e.g. `CARD_RESTART_NOTICE`. */
  notice: string | null;
};

/**
 * Step 2 of a QR check on Android/iOS. The card front is photographed automatically right after its
 * QR is read (the QR is printed on it, so the card is in frame), read on the device (the photo is
 * deleted right after) and checked. This panel shows the state (title and message, or the restart
 * notice), and Try again / Type the printed ID instead / Cancel after the automatic reads failed.
 * The details-read progress is the floating bar on the camera (`CardReadProgress` in the
 * Viewfinder), not part of this panel. Only the title (and the restart notice) is a live region.
 */
export function CardCapture({
  reading,
  checking,
  error,
  onRetry,
  onCancel,
  onTypeInstead,
  notice,
}: CardCaptureProps) {
  const theme = useTheme();
  const busy = reading || checking;
  const failed = !busy && error !== null;
  const title = checking ? CARD_CHECKING_TITLE : failed ? CARD_UNREADABLE_TITLE : CARD_READING_TITLE;
  return (
    <Card compact style={[styles.card, { borderColor: failed ? theme.error : theme.primary }]} testID="card-capture-step">
      <View style={styles.heading}>
        {busy ? (
          <ActivityIndicator size="small" color={theme.primary} testID="card-reading-spinner" />
        ) : (
          <Icon name="badge" size={24} color={failed ? theme.error : theme.primary} />
        )}
        <View style={styles.headingText}>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={[Typography.titleMdDisplay, { color: theme.onSurface }]}
            testID="card-capture-title">
            {title}
          </Text>
          {notice !== null && !failed && !checking ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}
              testID="card-capture-message">
              {notice}
            </Text>
          ) : (
            <Text style={[Typography.bodyMd, { color: failed ? theme.error : theme.onSurfaceVariant }]} testID="card-capture-message">
              {failed ? error : CARD_READING_MESSAGE}
            </Text>
          )}
        </View>
      </View>
      <View style={styles.actions}>
        {failed ? (
          <Button label="Try again" icon="camera" onPress={onRetry} style={styles.action} testID="card-retry" />
        ) : null}
        {failed ? (
          <Button
            label={TYPE_INSTEAD_LABEL}
            variant="outline"
            onPress={onTypeInstead}
            style={styles.action}
            testID="card-type-instead"
          />
        ) : null}
        <Button
          label="Cancel / Scan again"
          icon="qr-code-scanner"
          variant="outline"
          disabled={checking}
          onPress={onCancel}
          style={styles.action}
          testID="card-capture-cancel"
        />
      </View>
    </Card>
  );
}
