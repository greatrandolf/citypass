import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { pendingText } from '@/utils/check-in-outbox';

import { styles } from './styles';

export const WAITING_TEXT = 'They are saved on this phone and sent when you are back online.';
export const NEEDS_LOCATION_TEXT = 'Open the route marked "Needs new location" to update the location and retry, or to discard it.';

export type OutboxBannerProps = {
  count: number;
  /** Items rejected for their location: Retry all skips them (the same fix would be rejected again). */
  needsLocation: number;
  sending: boolean;
  onRetryAll: () => void;
};

/** "N check-ins not sent yet" with Retry all (plan M8). Nothing when none is waiting. */
export function OutboxBanner({ count, needsLocation, sending, onRetryAll }: OutboxBannerProps) {
  if (count === 0) return null;
  const waiting = count - needsLocation;
  const message = needsLocation === 0 ? WAITING_TEXT : waiting === 0 ? NEEDS_LOCATION_TEXT : `${WAITING_TEXT} ${NEEDS_LOCATION_TEXT}`;
  return (
    <Banner variant="info" title={pendingText(count)} message={message} testID="outbox-banner">
      {waiting > 0 ? (
        <Button
          label="Retry all"
          loadingLabel="Sending…"
          icon="refresh"
          variant="outline"
          size="sm"
          loading={sending}
          onPress={onRetryAll}
          style={styles.retry}
          testID="retry-all"
        />
      ) : null}
    </Banner>
  );
}
