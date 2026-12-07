/** sweeper-mobile-check-in AC-14, AC-16, AC-17, AC-27, AC-28, AC-29: the route list. Synthetic data, fixed clock. */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { resetOutboxSession } from '@/hooks/use-check-in-outbox';
import { clearSweeperSession } from '@/hooks/use-sweeper-board';
import { authService, sweeperService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState, emitAppState } from '../../../../../jest/app-state';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { outboxFilesControl } from '../../../../../jest/fakes/check-in-outbox-files';
import { locationControl } from '../../../../../jest/fakes/location';
import { TEST_INSPECTOR, TEST_SWEEPER, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { centerOf, CLEANER_IDS, MON_0410, outsideOf } from '../../../../../jest/fixtures/sweepers';
import { ROUTES_LOAD_ERROR, ROUTES_REFRESH_ERROR } from '..';

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

const PENDING_ID = '5e0f0000-0000-4000-8000-0000000000aa';
const pendingMeta = (patch: Record<string, unknown> = {}) => ({
  version: 1,
  clientRequestId: PENDING_ID,
  routeId: 'r1',
  routeNumber: 1,
  routeLabel: 'Test Street North',
  ownerUid: TEST_SWEEPER.id,
  capturedAt: new Date(MON_0410.getTime() - 5 * 60_000).toISOString(),
  rating: 4,
  location: { lat: 10.3005, lng: 123.8905, accuracyM: 12 },
  attempts: 1,
  lastOutcome: 'retry',
  lastReason: 'network',
  ...patch,
});

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0410 });
  fakeAuth.__reset();
  fakeSweepers.__reset();
  cameraControl.reset();
  clearSweeperSession();
  resetOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_SWEEPER);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function openList(url = '/sweepers') {
  const r = await renderRouter(appRoutes(), { initialUrl: url });
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
  return r;
}

const rowOf = (id: string) => within(screen.getByTestId(`route-row-${id}`));

describe('routes and shift (AC-14)', () => {
  it('shows the District picker and the rows sorted by number with cleaner, shift and status text', async () => {
    await openList();
    const picker = within(screen.getByTestId('district-picker'));
    expect(picker.getByRole('radio', { name: 'District 2', checked: true })).toBeOnTheScreen();
    expect(picker.getByRole('radio', { name: 'District 3', checked: false })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^route-row-/).map((n) => n.props.testID)).toEqual(['route-row-r1', 'route-row-r2', 'route-row-r3', 'route-row-r4']);

    expect(rowOf('r1').getByText('SAMPLE, ALPHA')).toBeOnTheScreen();
    expect(rowOf('r1').getByText('Mon–Fri · 4:00–8:00 AM')).toBeOnTheScreen();
    expect(rowOf('r1').getByText('Awaiting check-in')).toBeOnTheScreen();
    expect(rowOf('r1').getByText('Check-in open until 8:00 AM')).toBeOnTheScreen();

    expect(rowOf('r2').getByText('Route 2 · Test Street South')).toBeOnTheScreen();
    expect(rowOf('r2').getByText('Checked in 4:05 AM')).toBeOnTheScreen();

    expect(rowOf('r3').getByText('SAMPLE, CHARLIE')).toBeOnTheScreen();
    expect(rowOf('r3').getByText('Sat, Sun · 1:00–4:00 PM')).toBeOnTheScreen();
    expect(rowOf('r3').getByText('Off shift')).toBeOnTheScreen();
    expect(rowOf('r3').queryByText(/Check-in open/)).toBeNull();

    expect(rowOf('r4').getByText('No cleaner assigned')).toBeOnTheScreen();
    expect(rowOf('r4').getByText('Unassigned')).toBeOnTheScreen();
    // The other district's route is never shown.
    expect(screen.queryByText('Route 1 · Other District Road')).toBeNull();
  });

  it('check-in opens 15 minutes before the shift', async () => {
    jest.setSystemTime(new Date('2026-12-06T19:45:00Z'));
    await openList();
    expect(rowOf('r1').getByText('Off shift')).toBeOnTheScreen();
    expect(rowOf('r1').getByText('Check-in open until 8:00 AM')).toBeOnTheScreen();
  });

  it('choosing another district loads it, and an empty district says so', async () => {
    await openList();
    await fireEvent.press(screen.getByRole('radio', { name: 'District 3' }));
    expect(await screen.findByText('Route 1 · Other District Road')).toBeOnTheScreen();
    fakeSweepers.__data.routes = fakeSweepers.__data.routes.filter((r) => r.districtId !== 'district-3');
    await fireEvent(screen.getByTestId('route-list'), 'refresh');
    expect(await screen.findByText('No routes in this district yet')).toBeOnTheScreen();
  });
});

describe('route accessible name (AC-34; fix cycle 1, BUG-6)', () => {
  it('has no double period when the label ends with "."', async () => {
    fakeSweepers.__data.routes[0].label = 'Leon Kilat Jct.';
    await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    const row = await screen.findByTestId('route-row-r1');
    const name: string = row.props.accessibilityLabel;
    expect(name).toMatch(/^Route 1 · Leon Kilat Jct\. SAMPLE, ALPHA\. /);
    expect(name).not.toMatch(/\.\./);
  });
});

describe('minimal reads (AC-16)', () => {
  it('asks only for the cleaners of live assignments on the loaded routes', async () => {
    await openList();
    expect(fakeSweepers.__calls.getCleaners).toEqual([[CLEANER_IDS[0], CLEANER_IDS[1], CLEANER_IDS[2]]]);
  });

  it('with two assigned routes it gets exactly those two IDs', async () => {
    fakeSweepers.__data.assignments = fakeSweepers.__data.assignments.filter((a) => a.id !== 'a3');
    await openList();
    expect(fakeSweepers.__calls.getCleaners).toEqual([[CLEANER_IDS[0], CLEANER_IDS[1]]]);
  });
});

describe('refresh and errors (AC-17)', () => {
  it('reloads every 60 s while focused, stops while away, and reloads on focus', async () => {
    const r = await openList();
    expect(fakeSweepers.__calls.listRoutes).toHaveLength(1);
    await act(async () => jest.advanceTimersByTime(60_000));
    await waitFor(() => expect(fakeSweepers.__calls.listRoutes).toHaveLength(2));
    await act(async () => jest.advanceTimersByTime(60_000));
    await waitFor(() => expect(fakeSweepers.__calls.listRoutes).toHaveLength(3));

    await fireEvent.press(screen.getByRole('link', { name: 'Account' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/account'));
    await act(async () => jest.advanceTimersByTime(180_000));
    expect(fakeSweepers.__calls.listRoutes).toHaveLength(3);

    await act(async () => router.back());
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers'));
    await waitFor(() => expect(fakeSweepers.__calls.listRoutes).toHaveLength(4));
  });

  it('a 30 s tick turns "Checked in" into "Off shift" at the end of the shift, with no refetch', async () => {
    jest.setSystemTime(new Date('2026-12-06T23:59:40Z'));
    await openList();
    expect(rowOf('r2').getByText('Checked in 4:05 AM')).toBeOnTheScreen();
    const loads = fakeSweepers.__calls.listRoutes.length;
    await act(async () => jest.advanceTimersByTime(30_000));
    expect(rowOf('r2').getByText('Off shift')).toBeOnTheScreen();
    expect(fakeSweepers.__calls.listRoutes).toHaveLength(loads);
  });

  it('a failing first load shows the error with Retry; Retry after the failure clears renders the rows', async () => {
    fakeSweepers.__setFailure(new Error('offline'));
    await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    const banner = await screen.findByTestId('routes-error');
    expect(within(banner).getByRole('alert')).toHaveTextContent(ROUTES_LOAD_ERROR);
    fakeSweepers.__setFailure(null);
    await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
  });

  it('a failing later refresh keeps the rows and shows an info banner', async () => {
    await openList();
    fakeSweepers.__setFailure(new Error('offline'), 'listRoutes');
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(await screen.findByText(ROUTES_REFRESH_ERROR)).toBeOnTheScreen();
    expect(screen.getByText('Route 1 · Test Street North')).toBeOnTheScreen();
  });

  it('pull-to-refresh loads again', async () => {
    await openList();
    const before = fakeSweepers.__calls.listRoutes.length;
    await fireEvent(screen.getByTestId('route-list'), 'refresh');
    await waitFor(() => expect(fakeSweepers.__calls.listRoutes.length).toBe(before + 1));
  });
});

describe('automatic retry (AC-27)', () => {
  it('focusing /sweepers resends the pending item once, then it is gone', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    await openList();
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1));
    expect(fakeSweepers.__calls.submitCheckIn[0]).toMatchObject({ clientRequestId: PENDING_ID, routeId: 'r1', rating: 4, photoBase64: '/9j/seed' });
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
    expect(screen.queryByTestId('outbox-banner')).toBeNull();
  });

  it('returning to the foreground resends once; Retry all resends; two triggers at once make one call', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    fakeSweepers.__setSubmitOutcome('network', 'network', 'network');
    await openList();
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1));
    const banner = await screen.findByTestId('outbox-banner');
    expect(within(banner).getByText('1 check-in not sent yet')).toBeOnTheScreen();

    await emitAppState('active');
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(2));

    await fireEvent.press(within(screen.getByTestId('outbox-banner')).getByRole('button', { name: 'Retry all' }));
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(3));

    const hold = fakeSweepers.__holdSubmit();
    await emitAppState('active');
    await fireEvent.press(within(screen.getByTestId('outbox-banner')).getByRole('button', { name: /Retry all|Sending/ }));
    await emitAppState('active');
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(4);
    await act(async () => hold.release());
    await waitFor(() => expect(screen.queryByTestId('outbox-banner')).toBeNull());
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(4);
    expect(fakeSweepers.__calls.submitCheckIn.every((c) => c.clientRequestId === PENDING_ID)).toBe(true);
  });

  it('a late delivery rejected for no active shift is explained on the list and deleted', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    fakeSweepers.__setSubmitOutcome('no-active-shift');
    await openList();
    expect(await screen.findByText('Check-in for Route 1 was not accepted')).toBeOnTheScreen();
    expect(screen.getByText(/after the shift has ended is not accepted/)).toBeOnTheScreen();
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
  });
});

describe('kept check-ins that need a new location (AC-24, AC-27, AC-29; fix cycle 1)', () => {
  const fixableMeta = () => pendingMeta({ location: { ...outsideOf(0), accuracyM: 12 }, lastOutcome: 'fixable', lastReason: 'outside-route' });

  it('are not resent with the old location, and are marked "Needs new location"', async () => {
    outboxFilesControl.seed(PENDING_ID, fixableMeta());
    await openList();
    const banner = await screen.findByTestId('outbox-banner');
    expect(within(banner).getByText('1 check-in not sent yet')).toBeOnTheScreen();
    expect(within(banner).getByText(/Open the route marked "Needs new location"/)).toBeOnTheScreen();
    expect(within(banner).queryByRole('button', { name: 'Retry all' })).toBeNull();
    expect(rowOf('r1').getByText('Needs new location')).toBeOnTheScreen();
    expect(rowOf('r1').queryByText('Not sent yet')).toBeNull();
    await emitAppState('active');
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
  });

  it('Retry all resends only the items waiting for a connection', async () => {
    const OTHER_ID = '5e0f0000-0000-4000-8000-0000000000bb';
    outboxFilesControl.seed(PENDING_ID, fixableMeta());
    fakeSweepers.__setSubmitOutcome('network', 'network');
    outboxFilesControl.seed(OTHER_ID, pendingMeta({ clientRequestId: OTHER_ID, routeId: 'r2', routeNumber: 2 }));
    await openList();
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1));
    await fireEvent.press(within(await screen.findByTestId('outbox-banner')).getByRole('button', { name: 'Retry all' }));
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(2));
    expect(fakeSweepers.__calls.submitCheckIn.map((c) => c.clientRequestId)).toEqual([OTHER_ID, OTHER_ID]);
  });

  it('opening the route resumes it: Update location and retry sends the same ID, photo and rating with the new fix', async () => {
    outboxFilesControl.seed(PENDING_ID, fixableMeta());
    const r = await openList();
    await fireEvent.press(screen.getByTestId('route-row-r1'));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/check-in/r1'));
    const banner = await screen.findByTestId('check-in-fixable');
    expect(within(banner).getByText('You are outside Route 1. Move inside the route area, then update your location and retry.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Check-in photo').props.source).toEqual({ uri: 'data:image/jpeg;base64,/9j/seed' });
    expect(screen.queryByTestId('send-check-in')).toBeNull();

    await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
    await act(async () => locationControl.emit({ ...centerOf(0), accuracy: 8 }));
    await fireEvent.press(screen.getByRole('button', { name: 'Update location and retry' }));
    await screen.findByTestId('check-in-accepted');
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1);
    expect(fakeSweepers.__calls.submitCheckIn[0]).toMatchObject({
      clientRequestId: PENDING_ID,
      rating: 4,
      photoBase64: '/9j/seed',
      location: { ...centerOf(0), accuracyM: 8 },
    });
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
  });

  it('can be discarded from its route instead', async () => {
    outboxFilesControl.seed(PENDING_ID, fixableMeta());
    const r = await openList();
    await fireEvent.press(screen.getByTestId('route-row-r1'));
    await screen.findByTestId('check-in-fixable');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(within(await screen.findByTestId('leave-dialog')).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers'));
    expect(outboxFilesControl.names()).toEqual([]);
    expect(screen.queryByTestId('outbox-banner')).toBeNull();
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
  });

  it('a kept "Not sent yet" item also resumes on its route with Retry', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    fakeSweepers.__setSubmitOutcome('network');
    await openList();
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1));
    await fireEvent.press(screen.getByTestId('route-row-r1'));
    const banner = await screen.findByTestId('check-in-retry');
    await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
    await screen.findByTestId('check-in-accepted');
    expect(fakeSweepers.__calls.submitCheckIn.map((c) => c.clientRequestId)).toEqual([PENDING_ID, PENDING_ID]);
  });
});

describe('restart and retention (AC-28)', () => {
  it('an item left by an earlier run is shown as not sent yet', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    fakeSweepers.__setSubmitOutcome('network');
    await openList();
    expect(await screen.findByText('1 check-in not sent yet')).toBeOnTheScreen();
    expect(rowOf('r1').getByText('Not sent yet')).toBeOnTheScreen();
  });

  it('items older than 24 hours are deleted at start with a one-time notice', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta({ capturedAt: new Date(MON_0410.getTime() - 25 * 3_600_000).toISOString() }));
    await openList();
    expect(await screen.findByText('1 unsent check-in older than 24 hours was deleted.')).toBeOnTheScreen();
    expect(outboxFilesControl.removed).toEqual([`${PENDING_ID}.json`, `${PENDING_ID}.jpg`]);
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
    await fireEvent.press(within(screen.getByTestId('outbox-notice')).getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByTestId('outbox-notice')).toBeNull();
  });

  it("another user's items are deleted when a different user signs in", async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta({ ownerUid: 'someone-else' }));
    await openList();
    await waitFor(() => expect(outboxFilesControl.removed).toEqual([`${PENDING_ID}.json`, `${PENDING_ID}.jpg`]));
    expect(screen.queryByTestId('outbox-banner')).toBeNull();
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
  });

  it('a vendor-only sign-in also deletes another user’s items and never sends them', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    await renderRouter(appRoutes(), { initialUrl: '/' });
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
  });
});

describe('Account note (AC-29)', () => {
  it('shows the unsent count, and nothing when none is pending', async () => {
    outboxFilesControl.seed(PENDING_ID, pendingMeta());
    fakeSweepers.__setSubmitOutcome('network');
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers/account' });
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/account'));
    expect(await screen.findByText('You have 1 check-in not sent yet. It is sent after you sign in again.')).toBeOnTheScreen();
  });

  it('nothing is shown when no check-in is pending', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers/account' });
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/account'));
    expect(await screen.findByLabelText('Role: Street Sweepers')).toBeOnTheScreen();
    expect(screen.queryByTestId('unsent-note')).toBeNull();
  });

  it('a sweeper-only Account uses check-in wording, not scan results; the vendor Account is unchanged (BUG-5)', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers/account' });
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/account'));
    expect(await screen.findByText('Signing out keeps check-ins not sent yet on this phone.')).toBeOnTheScreen();
    expect(screen.queryByText(/scan results/)).toBeNull();
    r.unmount();

    fakeAuth.__signInAs(TEST_INSPECTOR);
    const v = await renderRouter(appRoutes(), { initialUrl: '/account' });
    await waitFor(() => expect(v.getPathname()).toBe('/account'));
    expect(await screen.findByText("Signing out clears this session's scan results from the device.")).toBeOnTheScreen();
    expect(screen.queryByText(/check-ins not sent yet on this phone/)).toBeNull();
  });
});
