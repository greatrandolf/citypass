import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { Typography } from '@/constants/theme';
import type { SendResult } from '@/hooks/use-check-in-outbox';
import { useTheme } from '@/hooks/use-theme';
import { formatManilaTime, formatOccurrence } from '@/utils/sweeper-schedule';

import { styles } from './styles';

export type CheckInResultProps = {
  result: SendResult;
  routeTitle: string;
  sending: boolean;
  /** Why "Update location and retry" is disabled (no usable fix yet), or null. */
  updateBlocked: string | null;
  onDone: () => void;
  onRetry: () => void;
  onUpdateAndRetry: () => void;
  onRetake: () => void;
};

export const ACCEPTED_TITLE = 'Check-in accepted';
export const DUPLICATE_TEXT = 'This check-in was already received.';

/** What happened to the check-in: accepted (or already received), or why not and what to do next. */
export function CheckInResult({ result, routeTitle, sending, updateBlocked, onDone, onRetry, onUpdateAndRetry, onRetake }: CheckInResultProps) {
  const theme = useTheme();
  if (result.outcome === 'accepted') {
    const r = result.result;
    return (
      <Banner variant="success" title={ACCEPTED_TITLE} message={routeTitle} testID="check-in-accepted">
        <View style={styles.lines}>
          <Text style={[Typography.bodyMd, { color: theme.onSuccessContainer }]}>{`Received at ${formatManilaTime(r.receivedAt)}`}</Text>
          <Text style={[Typography.bodyMd, { color: theme.onSuccessContainer }]}>{`Shift: ${formatOccurrence(r.occurrence)}`}</Text>
          {r.rating !== null ? <Text style={[Typography.bodyMd, { color: theme.onSuccessContainer }]}>{`Rated ${r.rating} of 5`}</Text> : null}
          {r.duplicate ? <Text style={[Typography.bodyMd, { color: theme.onSuccessContainer }]}>{DUPLICATE_TEXT}</Text> : null}
        </View>
        <Button label="Done" icon="check" onPress={onDone} style={styles.action} testID="check-in-done" />
      </Banner>
    );
  }

  const { outcome, message } = result;
  return (
    <Banner
      variant={outcome === 'retry' ? 'info' : 'error'}
      title={outcome === 'retry' ? 'Not sent yet' : 'Check-in not accepted'}
      message={message}
      testID={`check-in-${outcome}`}>
      <View style={styles.actions}>
        {outcome === 'retry' ? (
          <Button label="Retry" loadingLabel="Sending…" icon="refresh" loading={sending} onPress={onRetry} testID="check-in-retry-button" />
        ) : null}
        {outcome === 'fixable' ? (
          <Button
            label="Update location and retry"
            loadingLabel="Sending…"
            icon="my-location"
            loading={sending}
            disabled={updateBlocked !== null}
            onPress={onUpdateAndRetry}
            testID="check-in-update-retry"
          />
        ) : null}
        {outcome === 'final' ? <Button label="Done" icon="check" onPress={onDone} testID="check-in-done" /> : null}
        <Button label="Retake photo" icon="camera" variant="outline" disabled={sending} onPress={onRetake} testID="check-in-retake" />
      </View>
      {outcome === 'fixable' && updateBlocked ? (
        <Text style={[Typography.bodyMd, styles.reason, { color: theme.onErrorContainer }]}>{updateBlocked}</Text>
      ) : null}
    </Banner>
  );
}
