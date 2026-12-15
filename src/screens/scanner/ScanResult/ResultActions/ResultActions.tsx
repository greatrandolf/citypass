import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useReportOutbox } from '@/hooks/use-report-outbox';
import { useScanHistory } from '@/hooks/use-scan-history';
import { useTheme } from '@/hooks/use-theme';
import {
  AUTH_ERROR_MESSAGES,
  locationService,
  reportPhotos,
  SCAN_ERROR_MESSAGES,
  ScanError,
  scanService,
  type RecordActionOptions,
  type ReportLocation,
  type ScanErrorCode,
  type ScanResult,
} from '@/services';
import { formatTime } from '@/utils/dates';
import { REPORT_NOT_SENT_TEXT, type ReportOutboxItem } from '@/utils/report-outbox';
import { actionContent, statusContent } from '@/utils/scan-status';

import { ReportNote } from '../ReportNote';
import { styles } from './styles';

export const PHOTO_HELPER_TEXT = 'The photo, your note and your location are sent to Cebu City for investigation.';
export const SENDING_WITH_PHOTO = 'Sending report with photo…';
export const RETRY_REPORT = 'Retry report';
export const REPORT_WITHOUT_PHOTO = 'Report without photo';
export const SEND_NOW = 'Send now';
export const SEND_WITHOUT_PHOTO = 'Send without photo';

export type ResultActionsProps = {
  result: ScanResult;
  onScanNext: () => void;
  /** The captured ID-card photo kept for this (reportable) result, or null. */
  photoUri?: string | null;
  onViewPhoto?: () => void;
};

type ActionError = { code: ScanErrorCode | null; message: string };

/** Failures kept as "Not sent yet" in the report outbox (D10). */
const RETRY_CODES: readonly ScanErrorCode[] = ['network', 'upload'];

/** What the history and notices call a queued report, e.g. "Fake ID Card · CEB-VND-2026-0418". */
function queueLabel(result: ScanResult): string {
  const title = statusContent(result).label;
  const id = result.checkedId ?? result.printedId;
  return id ? `${title} · ${id}` : title;
}

/** The follow-up of an off-site check: the server logged the report itself (off-site-vending-report). */
export const OFF_SITE_DONE_LABEL = 'Off-site report logged';

/** Adds the captured ID-card photo to the logged off-site report. */
export const SEND_OFF_SITE_PHOTO = 'Send captured photo';

/**
 * The status's follow-up (recorded once on the server) and "Scan Next ID". A reportable result also
 * takes an optional note (inspector-reports-log D8) and, best effort, where the report was made
 * (D9); with a kept photo it offers "View captured photo", and Report sends the photo in the same
 * call (scan-report-photo D4, Amendment A1). A refused photo can be reported without it.
 *
 * When the report outbox is mounted (the scanner area), a report that fails for a connection
 * reason is kept on the phone as "Not sent yet" (D10) with "Send now", and is resent when the app
 * returns to the foreground. Without it (component tests), a failed send can be retried here.
 */
export function ResultActions({ result, onScanNext, photoUri = null, onViewPhoto }: ResultActionsProps) {
  const theme = useTheme();
  const { signOut, session } = useAuth();
  const { markRecorded } = useScanHistory();
  const outbox = useReportOutbox();
  const [saving, setSaving] = useState<'plain' | 'photo' | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [note, setNote] = useState('');
  const busy = useRef(false);
  const action = actionContent(result.status);
  const recorded = result.recorded;
  const reportable = action.action === 'reported' && !recorded;
  const queued: ReportOutboxItem | undefined = reportable ? outbox.items.find((i) => i.scanId === result.scanId) : undefined;
  // off-site-vending-report: the server logged the report; the captured photo can still be added.
  const offSitePhoto = !!result.offSite && photoUri !== null && !recorded?.withPhoto;
  const hasPhoto = (photoUri !== null && reportable) || offSitePhoto;
  const queuedResult = outbox.results[result.scanId];

  /** Keeps a report that did not reach the server (D10). False when it could not be kept. */
  const keepForLater = async (code: ScanErrorCode, sendPhoto: boolean, trimmed: string, location: ReportLocation | null) => {
    const ownerUid = outbox.available ? (session?.user.id ?? null) : null;
    if (!ownerUid) return false;
    let photoBase64: string | null = null;
    if (sendPhoto && photoUri) {
      try {
        photoBase64 = await scanService.prepareReportPhoto(photoUri);
      } catch {
        return false;
      }
    }
    const item: ReportOutboxItem = {
      version: 1,
      scanId: result.scanId,
      ownerUid,
      status: result.status,
      label: queueLabel(result),
      note: trimmed || null,
      location,
      hasPhoto: photoBase64 !== null,
      createdAt: new Date().toISOString(),
      attempts: 1,
      lastOutcome: 'retry',
      lastError: code,
    };
    try {
      await outbox.enqueue(item, photoBase64);
      return true;
    } catch {
      return false;
    }
  };

  const record = async (withPhoto: boolean) => {
    if (busy.current || saving || recorded || queued) return;
    busy.current = true;
    const sendPhoto = withPhoto && hasPhoto;
    setSaving(sendPhoto ? 'photo' : 'plain');
    setError(null);
    const trimmed = action.action === 'reported' ? note.trim() : '';
    let location: ReportLocation | null = null;
    try {
      // Best effort and bounded (5 s): never blocks the report (D9).
      if (action.action === 'reported') location = await locationService.currentFix();
      const options: RecordActionOptions = {};
      if (sendPhoto && photoUri) options.photoUri = photoUri;
      if (trimmed) options.note = trimmed;
      if (location) options.location = location;
      const sent = await scanService.recordAction(result.scanId, action.action, Object.keys(options).length > 0 ? options : undefined);
      markRecorded(result.scanId, sent);
      // Reported: the kept photo (sent or not) is no longer needed on this phone.
      reportPhotos.consume(result.scanId);
    } catch (e) {
      if (e instanceof ScanError && e.code === 'not-authorized') {
        await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
        return;
      }
      if (
        e instanceof ScanError &&
        action.action === 'reported' &&
        RETRY_CODES.includes(e.code) &&
        (await keepForLater(e.code, sendPhoto, trimmed, location))
      ) {
        return;
      }
      setError(e instanceof ScanError ? { code: e.code, message: e.message } : { code: null, message: SCAN_ERROR_MESSAGES.network });
    } finally {
      busy.current = false;
      setSaving(null);
    }
  };

  const sendOffSitePhoto = async () => {
    if (busy.current || saving || !offSitePhoto || !photoUri) return;
    busy.current = true;
    setSaving('photo');
    setError(null);
    try {
      const sent = await scanService.recordAction(result.scanId, 'reported', { photoUri });
      markRecorded(result.scanId, { ...sent, withPhoto: true });
      reportPhotos.consume(result.scanId);
    } catch (e) {
      if (e instanceof ScanError && e.code === 'not-authorized') {
        await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
        return;
      }
      setError(e instanceof ScanError ? { code: e.code, message: e.message } : { code: null, message: SCAN_ERROR_MESSAGES.network });
    } finally {
      busy.current = false;
      setSaving(null);
    }
  };

  const sendQueued = (withoutPhoto: boolean) => {
    if (!queued) return;
    void outbox.send(queued.scanId, { withoutPhoto }).catch(() => undefined);
  };

  const doneTime = recorded ? formatTime(recorded.actionAt) : null;
  const doneLabel = result.offSite
    ? [OFF_SITE_DONE_LABEL, doneTime, recorded?.withPhoto ? 'with photo' : null].filter(Boolean).join(' · ')
    : [action.doneLabel, doneTime, recorded?.withPhoto ? 'with photo' : null].filter(Boolean).join(' · ');
  const photoRejected = hasPhoto && !queued && error?.code === 'photo-rejected';
  const primaryLabel = hasPhoto && error?.code === 'upload' ? RETRY_REPORT : action.label;
  const queuedSending = queued ? outbox.sending.has(queued.scanId) : false;
  const queuedFixable = queued?.lastOutcome === 'fixable';
  // A report the server refused for good after it was queued (deleted): say why.
  const finalMessage = !queued && reportable && queuedResult?.outcome === 'final' ? queuedResult.message : null;
  const shownError = error?.message ?? finalMessage;

  return (
    <View style={styles.root}>
      {hasPhoto && onViewPhoto ? (
        <Button
          label="View captured photo"
          accessibilityLabel="View captured photo of the ID card"
          icon="photo"
          variant="outline"
          onPress={onViewPhoto}
          disabled={saving !== null || queuedSending}
          fullWidth
          testID="view-photo"
        />
      ) : null}
      {reportable && !queued ? <ReportNote value={note} onChangeText={setNote} disabled={saving !== null} /> : null}
      {recorded ? (
        <>
          <Button label={doneLabel} icon="check" variant="secondary" disabled fullWidth testID="action-done" />
          {offSitePhoto ? (
            <>
              <Button
                label={SEND_OFF_SITE_PHOTO}
                loadingLabel="Sending photo…"
                icon="camera"
                variant="danger"
                loading={saving === 'photo'}
                onPress={() => void sendOffSitePhoto()}
                fullWidth
                style={styles.primary}
                testID="send-off-site-photo"
              />
              {error ? (
                <Text accessibilityRole="alert" style={[Typography.labelMd, styles.error, { color: theme.error }]} testID="action-error">
                  {error.message}
                </Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : queued ? (
        <View style={styles.queued} testID="report-queued">
          <Text
            accessibilityLiveRegion="polite"
            style={[Typography.bodyMd, styles.helper, { color: theme.onSurface }]}
            testID="report-not-sent">
            {REPORT_NOT_SENT_TEXT}
          </Text>
          {queuedFixable ? (
            <>
              <Text accessibilityRole="alert" style={[Typography.labelMd, styles.error, { color: theme.error }]} testID="action-error">
                {SCAN_ERROR_MESSAGES['photo-rejected']}
              </Text>
              <Button
                label={SEND_WITHOUT_PHOTO}
                loadingLabel="Sending…"
                icon={action.icon}
                variant="danger-outline"
                loading={queuedSending}
                onPress={() => sendQueued(true)}
                fullWidth
                style={styles.primary}
                testID="send-without-photo"
              />
            </>
          ) : (
            <Button
              label={SEND_NOW}
              loadingLabel="Sending…"
              icon="refresh"
              variant={action.variant}
              loading={queuedSending}
              onPress={() => sendQueued(false)}
              fullWidth
              style={styles.primary}
              testID="send-now"
            />
          )}
        </View>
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
      {shownError && !queued ? (
        <Text accessibilityRole="alert" style={[Typography.labelMd, styles.error, { color: theme.error }]} testID="action-error">
          {shownError}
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
