import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useScanHistory } from '@/hooks/use-scan-history';
import { useTheme } from '@/hooks/use-theme';
import {
  AUTH_ERROR_MESSAGES,
  reportPhotos,
  SCAN_ERROR_MESSAGES,
  ScanError,
  scanService,
  type ScanErrorCode,
  type ScanResult,
} from '@/services';
import { formatTime } from '@/utils/dates';
import { actionContent } from '@/utils/scan-status';

import { styles } from './styles';

export const PHOTO_HELPER_TEXT = 'The captured photo will be sent with the report.';
export const SENDING_WITH_PHOTO = 'Sending report with photo…';
export const RETRY_REPORT = 'Retry report';
export const REPORT_WITHOUT_PHOTO = 'Report without photo';

export type ResultActionsProps = {
  result: ScanResult;
  onScanNext: () => void;
  /** The captured ID-card photo kept for this (reportable) result, or null. */
  photoUri?: string | null;
  onViewPhoto?: () => void;
};

type ActionError = { code: ScanErrorCode | null; message: string };

/**
 * The status's follow-up (recorded once on the server) and "Scan Next ID". A reportable result with
 * a kept photo also offers "View captured photo", and Report sends the photo in the same call
 * (scan-report-photo D4, Amendment A1). A failed send can be retried; a refused photo can be
 * reported without it, so the photo never blocks the report.
 */
export function ResultActions({ result, onScanNext, photoUri = null, onViewPhoto }: ResultActionsProps) {
  const theme = useTheme();
  const { signOut } = useAuth();
  const { markRecorded } = useScanHistory();
  const [saving, setSaving] = useState<'plain' | 'photo' | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const action = actionContent(result.status);
  const recorded = result.recorded;
  const hasPhoto = photoUri !== null && action.action === 'reported' && !recorded;

  const record = async (withPhoto: boolean) => {
    if (saving || recorded) return;
    const sendPhoto = withPhoto && hasPhoto;
    setSaving(sendPhoto ? 'photo' : 'plain');
    setError(null);
    try {
      const options = sendPhoto && photoUri ? { photoUri } : undefined;
      markRecorded(result.scanId, await scanService.recordAction(result.scanId, action.action, options));
      // Reported: the kept photo (sent or not) is no longer needed on this phone.
      reportPhotos.consume(result.scanId);
    } catch (e) {
      if (e instanceof ScanError && e.code === 'not-authorized') {
        await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
        return;
      }
      setError(e instanceof ScanError ? { code: e.code, message: e.message } : { code: null, message: SCAN_ERROR_MESSAGES.network });
    } finally {
      setSaving(null);
    }
  };

  const doneTime = recorded ? formatTime(recorded.actionAt) : null;
  const doneLabel = [action.doneLabel, doneTime, recorded?.withPhoto ? 'with photo' : null].filter(Boolean).join(' · ');
  const photoRejected = hasPhoto && error?.code === 'photo-rejected';
  const primaryLabel = hasPhoto && error?.code === 'upload' ? RETRY_REPORT : action.label;
  return (
    <View style={styles.root}>
      {hasPhoto && onViewPhoto ? (
        <Button
          label="View captured photo"
          accessibilityLabel="View captured photo of the ID card"
          icon="photo"
          variant="outline"
          onPress={onViewPhoto}
          disabled={saving !== null}
          fullWidth
          testID="view-photo"
        />
      ) : null}
      {recorded ? (
        <Button label={doneLabel} icon="check" variant="secondary" disabled fullWidth testID="action-done" />
      ) : (
        <Button
          label={primaryLabel}
          loadingLabel={saving === 'photo' ? SENDING_WITH_PHOTO : 'Saving…'}
          icon={action.icon}
          variant={action.variant}
          loading={saving !== null}
          onPress={() => void record(true)}
          fullWidth
          style={styles.primary}
          testID="action-primary"
        />
      )}
      {hasPhoto ? (
        // Polite live region: the busy state is announced without moving focus.
        <Text
          accessibilityLiveRegion="polite"
          style={[Typography.labelMd, styles.helper, { color: theme.onSurfaceVariant }]}
          testID="photo-helper">
          {saving === 'photo' ? SENDING_WITH_PHOTO : PHOTO_HELPER_TEXT}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={[Typography.labelMd, styles.error, { color: theme.error }]} testID="action-error">
          {error.message}
        </Text>
      ) : null}
      {photoRejected ? (
        <Button
          label={REPORT_WITHOUT_PHOTO}
          icon={action.icon}
          variant="danger-outline"
          onPress={() => void record(false)}
          disabled={saving !== null}
          fullWidth
          testID="report-without-photo"
        />
      ) : null}
      <Button label="Scan Next ID" icon="qr-code-scanner" variant="outline" onPress={onScanNext} fullWidth testID="scan-next" />
    </View>
  );
}
