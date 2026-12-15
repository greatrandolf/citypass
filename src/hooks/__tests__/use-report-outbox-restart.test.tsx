/**
 * inspector-reports-log AC21 "Restart": a report not sent by one app run is loaded by the next. Its
 * own file because it mounts the provider twice (a fresh provider over the same fake files).
 */
import { screen } from '@testing-library/react-native';

import { resetReportOutboxSession } from '@/hooks/use-report-outbox';
import { authService, scanService } from '@/services';
import { REPORT_OUTBOX_MAX_AGE_MS } from '@/utils/report-outbox';

import { TEST_INSPECTOR, type FakeAuthService, type FakeScanService } from '../../../jest/fakes';
import { reportOutboxFilesControl } from '../../../jest/fakes/report-outbox-files';
import { outboxApi, mountOutbox, seedReportItem } from '../../../jest/report-outbox-probe';

const fakeAuth = authService as FakeAuthService;

beforeEach(() => {
  fakeAuth.__reset();
  (scanService as FakeScanService).__reset();
  resetReportOutboxSession();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});

it('unexpired items survive a remount; the expiry notice is shown once per app start', async () => {
  seedReportItem({ scanId: 'fresh1' });
  seedReportItem({ scanId: 'old1', createdAt: new Date(Date.now() - REPORT_OUTBOX_MAX_AGE_MS - 1000).toISOString() });
  const first = await mountOutbox();
  expect(outboxApi().notice).toBe('1 unsent report older than 24 hours was deleted.');
  first.unmount();

  await mountOutbox();
  expect(screen.getByTestId('outbox-count')).toHaveTextContent('1');
  expect(outboxApi().items[0]).toMatchObject({ scanId: 'fresh1', note: 'Seen at stall 4', hasPhoto: true });
  expect(outboxApi().notice).toBeNull();
  expect(reportOutboxFilesControl.names()).toEqual(['fresh1.jpg', 'fresh1.json']);
});
