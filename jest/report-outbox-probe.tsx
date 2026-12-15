/**
 * TEST-ONLY helpers for the report outbox provider (inspector-reports-log D10): a probe that exposes
 * the provider value, a mount over the real providers, and a seeded queue item (synthetic data).
 */
import { render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ReportOutboxProvider, useReportOutbox, type ReportOutboxValue } from '@/hooks/use-report-outbox';
import type { ReportOutboxItem } from '@/utils/report-outbox';

import { TEST_INSPECTOR } from './fakes';
import { reportOutboxFilesControl } from './fakes/report-outbox-files';
import { AppProviders } from './providers';

let latest: ReportOutboxValue | undefined;

/** The value of the most recently rendered probe. */
export function outboxApi(): ReportOutboxValue {
  if (!latest) throw new Error('The outbox probe has not rendered.');
  return latest;
}

export function OutboxProbe() {
  latest = useReportOutbox();
  return <Text testID="outbox-count">{latest.ready ? latest.items.length : 'loading'}</Text>;
}

/** Renders the probe inside the app providers and the report outbox provider; waits for the load. */
export async function mountOutbox() {
  latest = undefined;
  const view = await render(
    <AppProviders>
      <ReportOutboxProvider>
        <OutboxProbe />
      </ReportOutboxProvider>
    </AppProviders>,
  );
  await waitFor(() => expect(latest?.ready).toBe(true));
  return view;
}

/** Puts a queue item (and its photo, unless null) on the fake disk. */
export function seedReportItem(over: Partial<ReportOutboxItem> = {}, photo: string | null = '/9j/seed'): ReportOutboxItem {
  const item: ReportOutboxItem = {
    version: 1,
    scanId: 'scan-1',
    ownerUid: TEST_INSPECTOR.id,
    status: 'tampered',
    label: 'Fake ID',
    note: 'Seen at stall 4',
    location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 },
    hasPhoto: photo !== null,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    attempts: 1,
    lastOutcome: 'retry',
    lastError: 'network',
    ...over,
  };
  reportOutboxFilesControl.seed(item.scanId, item, photo);
  return item;
}
