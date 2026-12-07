/**
 * sweeper-mobile-check-in AC-28: a capture kept by one app run is loaded by the next. Its own file
 * because it renders the app twice (a fresh provider and router over the same fake files).
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { resetOutboxSession } from '@/hooks/use-check-in-outbox';
import { clearSweeperSession } from '@/hooks/use-sweeper-board';
import { authService, sweeperService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState } from '../../../../../jest/app-state';
import { outboxFilesControl } from '../../../../../jest/fakes/check-in-outbox-files';
import { fakeUuid } from '../../../../../jest/fakes/crypto';
import { locationControl } from '../../../../../jest/fakes/location';
import { TEST_SWEEPER, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { centerOf, MON_0410 } from '../../../../../jest/fixtures/sweepers';

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0410 });
  fakeAuth.__reset();
  fakeSweepers.__reset();
  clearSweeperSession();
  resetOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_SWEEPER);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('a capture not sent yet is shown again after a restart, and sent from there', async () => {
  fakeSweepers.__setSubmitOutcome('network', 'network');
  const first = await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
  await act(async () => router.push('/sweepers/check-in/r1'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));
  await screen.findByTestId('photo-preview');
  await fireEvent.press(screen.getByRole('button', { name: '4 stars' }));
  await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
  await act(async () => locationControl.emit({ ...centerOf(0), accuracy: 12 }));
  await fireEvent.press(screen.getByTestId('send-check-in'));
  await screen.findByTestId('check-in-retry');
  const id = fakeUuid(1);
  expect(outboxFilesControl.names()).toEqual([`${id}.jpg`, `${id}.json`]);

  // Restart: a fresh provider reads the same files.
  first.unmount();
  clearSweeperSession();
  resetOutboxSession();
  await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  expect(await screen.findByText('1 check-in not sent yet')).toBeOnTheScreen();
  expect(within(screen.getByTestId('route-row-r1')).getByText('Not sent yet')).toBeOnTheScreen();

  // The focus retry (the second queued network failure) keeps it; Retry all then sends it.
  await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(2));
  await fireEvent.press(within(screen.getByTestId('outbox-banner')).getByRole('button', { name: 'Retry all' }));
  await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
  expect(fakeSweepers.__calls.submitCheckIn.map((c) => c.clientRequestId)).toEqual([id, id, id]);
});
