import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useReportOutbox } from '@/hooks/use-report-outbox';
import { useTheme } from '@/hooks/use-theme';
import { SCAN_ERROR_MESSAGES } from '@/services';
import { reportPendingText, type ReportOutboxItem } from '@/utils/report-outbox';

import { styles } from './styles';

export const REPORT_OUTBOX_TEXT = {
  pendingHint: 'They are sent when you are back online.',
  photoHint: 'A photo could not be sent. Choose "Send without photo" to send that report without it.',
  sendNow: 'Send now',
  sendWithoutPhoto: 'Send without photo',
  notSent: 'Not sent yet',
} as const;

/**
 * The report outbox on the Results tab (inspector-reports-log D10): "2 reports not sent yet" with
 * Send now, the one-time "older than 24 hours were deleted" notice, and reports the server refused
 * for good. Renders nothing when there is nothing to say. Each queued report is listed with its own
 * action ("Send without photo" when its photo was refused, else "Send now"), so it can be sent after
 * a restart or a new sign-in, when the session history no longer has its result (fix cycle 1, defect 2).
 */
export function ReportOutboxBanner() {
  const { items, sending, notice, dismissNotice, rejections, dismissRejection, retryAll, send } = useReportOutbox();
  const waiting = items.filter((i) => i.lastOutcome !== 'fixable');
  const needPhotoChoice = items.length - waiting.length;
  if (items.length === 0 && !notice && rejections.length === 0) return null;
  const busy = items.some((i) => sending.has(i.scanId));
  return (
    <View style={styles.root} testID="report-outbox-banner">
      {items.length > 0 ? (
        <Banner
          variant="info"
          title={reportPendingText(items.length)}
          message={needPhotoChoice > 0 ? REPORT_OUTBOX_TEXT.photoHint : REPORT_OUTBOX_TEXT.pendingHint}
          testID="report-outbox-pending">
          {waiting.length > 0 ? (
            <Button
              label={REPORT_OUTBOX_TEXT.sendNow}
              loadingLabel="Sending…"
              icon="refresh"
              variant="outline"
              loading={busy}
              onPress={() => void retryAll()}
              style={styles.action}
              testID="report-outbox-send-now"
            />
          ) : null}
          {items.map((item) => (
            <OutboxItemRow
              key={item.scanId}
              item={item}
              sending={sending.has(item.scanId)}
              onSend={(withoutPhoto) => void send(item.scanId, { withoutPhoto }).catch(() => undefined)}
            />
          ))}
        </Banner>
      ) : null}
      {notice ? <Banner variant="info" message={notice} onDismiss={dismissNotice} testID="report-outbox-notice" /> : null}
      {rejections.map((r) => (
        <Banner key={r.scanId} variant="error" message={r.message} onDismiss={() => dismissRejection(r.scanId)} testID={`report-outbox-rejected-${r.scanId}`} />
      ))}
    </View>
  );
}

function OutboxItemRow({ item, sending, onSend }: { item: ReportOutboxItem; sending: boolean; onSend: (withoutPhoto: boolean) => void }) {
  const theme = useTheme();
  const fixable = item.lastOutcome === 'fixable';
  const label = fixable ? REPORT_OUTBOX_TEXT.sendWithoutPhoto : REPORT_OUTBOX_TEXT.sendNow;
  return (
    <View style={[styles.item, { borderTopColor: theme.outlineVariant }]} testID={`report-outbox-item-${item.scanId}`}>
      <Text style={[Typography.labelMd, { color: theme.onSurface }]}>{item.label}</Text>
      <Text style={[Typography.bodyMd, { color: fixable ? theme.error : theme.onSurfaceVariant }]}>
        {fixable ? SCAN_ERROR_MESSAGES['photo-rejected'] : REPORT_OUTBOX_TEXT.notSent}
      </Text>
      <Button
        label={label}
        accessibilityLabel={`${label}: ${item.label}`}
        loadingLabel="Sending…"
        icon={fixable ? 'report' : 'refresh'}
        variant={fixable ? 'danger-outline' : 'outline'}
        size="sm"
        loading={sending}
        onPress={() => onSend(fixable)}
        style={styles.action}
        testID={fixable ? `report-outbox-send-without-photo-${item.scanId}` : `report-outbox-send-${item.scanId}`}
      />
    </View>
  );
}
