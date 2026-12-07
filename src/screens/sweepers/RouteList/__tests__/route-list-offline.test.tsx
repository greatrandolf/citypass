/**
 * sweeper-mobile-check-in AC-17 (fix cycle 1, BUG-1 / BUG-2): the route list over the REAL Firebase
 * sweeper service and Firestore backend, with `firebase/firestore` replaced by a model of the SDK's
 * offline behaviour (`getDocs` resolves from the cache; see `jest/fakes/firestore-sdk.ts`). Its own
 * file because it mocks `firebase/firestore` for every module it loads.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { resetOutboxSession } from '@/hooks/use-check-in-outbox';
import { clearSweeperSession } from '@/hooks/use-sweeper-board';
import { authService, sweeperService } from '@/services';
import { firestoreSweeperBackend } from '@/services/firebase/sweeper-backend';
import { createFirebaseSweeperService } from '@/services/sweepers.firebase';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState } from '../../../../../jest/app-state';
import { TEST_SWEEPER, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { firestoreSdkControl } from '../../../../../jest/fakes/firestore-sdk';
import { FIXTURE_CLEANERS, FIXTURE_DISTRICTS, fixtureAssignments, fixtureRoutes, MON_0410 } from '../../../../../jest/fixtures/sweepers';
import { ROUTES_LOAD_ERROR, ROUTES_REFRESH_ERROR } from '..';

jest.mock('firebase/firestore', () =>
  jest.requireActual<typeof import('../../../../../jest/fakes/firestore-sdk')>('../../../../../jest/fakes/firestore-sdk').firestoreSdkModule,
);
jest.mock('@/services/firebase/firestore', () => ({ getAppFirestore: () => ({}) }));

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map(({ id, ...rest }) => [id, rest]));

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0410 });
  fakeAuth.__reset();
  fakeSweepers.__reset();
  clearSweeperSession();
  resetOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_SWEEPER);

  firestoreSdkControl.reset();
  firestoreSdkControl.seed('sweeperDistricts', byId(FIXTURE_DISTRICTS));
  firestoreSdkControl.seed('sweeperRoutes', byId(fixtureRoutes()));
  firestoreSdkControl.seed('sweeperAssignments', byId(fixtureAssignments()));
  firestoreSdkControl.seed('sweeperCleaners', byId(FIXTURE_CLEANERS));

  // The list's reads go through the real service and backend (only the SDK is modelled).
  const real = createFirebaseSweeperService({ backend: firestoreSweeperBackend, call: jest.fn(), prepareJpeg: jest.fn() });
  jest.spyOn(fakeSweepers, 'listDistricts').mockImplementation(() => real.listDistricts());
  jest.spyOn(fakeSweepers, 'listRoutes').mockImplementation((id) => real.listRoutes(id));
  jest.spyOn(fakeSweepers, 'listActiveAssignments').mockImplementation(() => real.listActiveAssignments());
  jest.spyOn(fakeSweepers, 'getCleaners').mockImplementation((ids) => real.getCleaners(ids));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('an offline first load shows the load error with Retry, not "No districts yet" (BUG-1)', async () => {
  firestoreSdkControl.setOnline(false);
  await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  const banner = await screen.findByTestId('routes-error');
  expect(within(banner).getByRole('alert')).toHaveTextContent(ROUTES_LOAD_ERROR);
  expect(screen.queryByText('No districts yet')).toBeNull();

  firestoreSdkControl.setOnline(true);
  await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
});

it('an offline later refresh keeps the rows and shows the info banner (BUG-2)', async () => {
  await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
  expect(screen.queryByTestId('refresh-error')).toBeNull();

  firestoreSdkControl.setOnline(false);
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(await screen.findByText(ROUTES_REFRESH_ERROR)).toBeOnTheScreen();
  expect(screen.getByText('Route 1 · Test Street North')).toBeOnTheScreen();

  firestoreSdkControl.setOnline(true);
  await act(async () => jest.advanceTimersByTime(60_000));
  await act(async () => undefined);
  expect(screen.queryByTestId('refresh-error')).toBeNull();
});

it('offline, a route the list already loaded still opens for check-in, so the capture can be kept (AC-26)', async () => {
  await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();

  firestoreSdkControl.setOnline(false);
  await fireEvent.press(screen.getByTestId('route-row-r1'));
  expect(await screen.findByTestId('check-in-route')).toHaveTextContent(/Route 1 · Test Street North/);
  expect(screen.queryByTestId('check-in-load-error')).toBeNull();
});

describe('the cached board belongs to one account (release review, fix cycle 2)', () => {
  const OTHER_SWEEPER = { ...TEST_SWEEPER, id: 'sweeper-test-2', name: 'Other Sweeper', email: 'other-sweeper@example.test' };

  /** Sweeper A loads the route list, which fills the in-memory board. */
  async function loadList() {
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
    return r;
  }
  /** The check-in screen shows its load error and nothing of the cached route. */
  async function expectCheckInLoadError() {
    expect(await screen.findByTestId('check-in-load-error')).toBeOnTheScreen();
    expect(within(screen.getByTestId('check-in-screen')).queryByText(/Test Street North/)).toBeNull();
  }

  it('a permission-denied read shows the error state, not the cached route', async () => {
    await loadList();
    firestoreSdkControl.refuse('permission-denied');
    await fireEvent.press(screen.getByTestId('route-row-r1'));
    await expectCheckInLoadError();
  });

  it('an unauthenticated read shows the error state, not the cached route', async () => {
    await loadList();
    firestoreSdkControl.refuse('unauthenticated');
    await fireEvent.press(screen.getByTestId('route-row-r1'));
    await expectCheckInLoadError();
  });

  it('a different account signing in cannot see the previous board through a deep link', async () => {
    const r = await loadList();
    firestoreSdkControl.setOnline(false);
    await act(async () => fakeAuth.__emitSessionChange(null));
    await act(async () => fakeAuth.__emitSessionChange(fakeAuth.__signInAs(OTHER_SWEEPER)));
    await act(async () => router.navigate('/sweepers/check-in/r1'));
    expect(r.getPathname()).toBe('/sweepers/check-in/r1');
    await expectCheckInLoadError();
  });

  it('a different account taking over the session without a sign-out cannot see the previous board', async () => {
    await loadList();
    firestoreSdkControl.setOnline(false);
    await act(async () => fakeAuth.__emitSessionChange(fakeAuth.__signInAs(OTHER_SWEEPER)));
    await act(async () => router.navigate('/sweepers/check-in/r1'));
    await expectCheckInLoadError();
  });

  it('signing out from the account screen clears the cached board', async () => {
    await loadList();
    firestoreSdkControl.setOnline(false);
    await act(async () => router.push('/sweepers/account'));
    await fireEvent.press(await screen.findByTestId('sign-out'));
    await waitFor(() => expect(fakeAuth.__persisted()).toBeNull());
    // The same account comes back while the server cannot be reached: nothing from before is shown.
    await act(async () => fakeAuth.__emitSessionChange(fakeAuth.__signInAs(TEST_SWEEPER)));
    await act(async () => router.navigate('/sweepers/check-in/r1'));
    await expectCheckInLoadError();
  });
});
