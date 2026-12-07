import { Modal, Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type LeaveDialogProps = {
  visible: boolean;
  /** The capture can be kept (photo, rating and a usable fix, or already saved). */
  canKeep: boolean;
  busy: boolean;
  onKeep: () => void;
  onDiscard: () => void;
  onStay: () => void;
};

export const LEAVE_TITLE = 'Leave without sending?';
export const LEAVE_KEEP_TEXT = 'This check-in will be saved on this phone and sent when you are back online.';
export const LEAVE_INCOMPLETE_TEXT = 'The photo has not been sent. It will be deleted from this phone.';

/** Asked when leaving the check-in screen with a capture that was not sent (plan M8). */
export function LeaveDialog({ visible, canKeep, busy, onKeep, onDiscard, onStay }: LeaveDialogProps) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <View style={[styles.scrim, { backgroundColor: theme.scrim }]}>
        <View
          style={[styles.dialog, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}
          accessibilityViewIsModal
          testID="leave-dialog">
          <Text accessibilityRole="header" style={[Typography.titleLgDisplay, { color: theme.onSurface }]}>
            {LEAVE_TITLE}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{canKeep ? LEAVE_KEEP_TEXT : LEAVE_INCOMPLETE_TEXT}</Text>
          <View style={styles.actions}>
            {canKeep ? <Button label="Keep and leave" loadingLabel="Saving…" loading={busy} onPress={onKeep} fullWidth testID="leave-keep" /> : null}
            <Button label="Discard" variant="danger-outline" disabled={busy} onPress={onDiscard} fullWidth testID="leave-discard" />
            <Button label="Stay" variant="text" disabled={busy} onPress={onStay} fullWidth testID="leave-stay" />
          </View>
        </View>
      </View>
    </Modal>
  );
}
