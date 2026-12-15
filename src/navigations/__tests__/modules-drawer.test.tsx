/**
 * sweeper-mobile-check-in AC-8 to AC-11 and ci-location-role AC32: modules, guards and the drawer.
 * Synthetic fake sessions only.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, NO_APP_ROLE_MESSAGE, sweeperService, type StaffUser } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { cameraControl } from '../../../jest/fakes/camera';
import { locationModule } from '../../../jest/fakes/location';
import { TEST_CCTO, TEST_INSPECTOR, TEST_OFFICER, TEST_SWEEPER, type FakeAuthService, type FakeSweeperService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

const DUAL: StaffUser = { id: 'dual-test-1', name: 'Test Dual', email: 'dual@example.test', roles: ['inspector', 'streetSweeper'] };
const SUPER: StaffUser = {
  id: 'superadmin-test-1',
  name: 'Test Super',
  email: 'super@example.test',
  roles: ['inspector', 'ciLocation', 'officer', 'streetSweeper', 'ccto', 'admin', 'superAdmin'],
};
const CI_SWEEPER: StaffUser = { id: 'ci-sweeper-test-1', name: 'Test Ci Sweeper', email: 'ci-sweeper@example.test', roles: ['ciLocation', 'streetSweeper'] };
const ADMIN_SWEEPER: StaffUser = { id: 'admin-sweeper-test-1', name: 'Test Admin Sweeper', email: 'as@example.test', roles: ['streetSweeper', 'admin'] };

beforeEach(() => {
  fakeAuth.__reset();
  fakeSweepers.__reset();
  cameraControl.reset();
});

describe('vendor-only users (AC-8)', () => {
  // ci-location-role Q2: an officer-only account no longer uses the app (see "no app role" below).
  it.each([['an inspector', TEST_INSPECTOR]])('%s lands on the Scanner with no menu button on Scanner, Results or Account', async (_label, user) => {
    fakeAuth.__signInAs(user);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tab-results'));
    await waitFor(() => expect(r.getPathname()).toBe('/results'));
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-account'));
    await waitFor(() => expect(r.getPathname()).toBe('/account'));
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    expect(screen.queryByText('Vendor Management')).toBeNull();
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it.each(['/sweepers', '/sweepers/check-in/r1', '/sweepers/account'])('%s redirects an inspector to the Scanner', async (url) => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
    expect(screen.queryByTestId('route-list-screen')).toBeNull();
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(fakeSweepers.__calls.listDistricts).toBe(0);
  });
});

describe('sweeper-only users (AC-9)', () => {
  it.each([
    ['a Street Sweeper', TEST_SWEEPER],
    ['an Admin of street sweepers', ADMIN_SWEEPER],
  ])('%s lands on the route list with no menu button', async (_label, user) => {
    fakeAuth.__signInAs(user);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    expect(screen.queryByTestId('viewfinder')).toBeNull();
    expect(screen.queryByTestId('tab-scanner')).toBeNull();
  });

  it.each(['/', '/results', '/account', '/result/scan-1', '/vendor/scan-1'])('%s redirects an Admin of street sweepers to /sweepers', async (url) => {
    fakeAuth.__signInAs(ADMIN_SWEEPER);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });

  it('the header Account button opens /sweepers/account with the role and Sign out', async () => {
    fakeAuth.__signInAs(TEST_SWEEPER);
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    await fireEvent.press(await screen.findByRole('link', { name: 'Account' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers/account'));
    expect(await screen.findByLabelText('Role: Street Sweepers')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
  });

  it('signed in, /login sends a Street Sweeper to the route list', async () => {
    fakeAuth.__signInAs(TEST_SWEEPER);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
  });
});

describe('dual-module users (AC-10)', () => {
  it.each([
    ['inspector + streetSweeper', DUAL],
    ['an expanded Super Admin', SUPER],
  ])('%s switches modules with the drawer', async (_label, user) => {
    fakeAuth.__signInAs(user);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');

    await fireEvent.press(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = within(screen.getByTestId('modules-drawer'));
    expect(drawer.getByText(user.name)).toBeOnTheScreen();
    expect(drawer.getByRole('button', { name: 'Vendor Management', selected: true })).toBeOnTheScreen();
    expect(drawer.getByRole('button', { name: 'Street Sweepers', selected: false })).toBeOnTheScreen();

    await fireEvent.press(drawer.getByRole('button', { name: 'Street Sweepers' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers'));
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
    // The vendor viewfinder's camera unmounts when its module loses focus (one preview at a time).
    expect(screen.queryByTestId('camera')).toBeNull();

    const menus = screen.getAllByRole('button', { name: 'Open menu' });
    await fireEvent.press(menus[menus.length - 1]);
    const again = within(screen.getByTestId('modules-drawer'));
    expect(again.getByRole('button', { name: 'Street Sweepers', selected: true })).toBeOnTheScreen();
    await fireEvent.press(again.getByRole('button', { name: 'Vendor Management' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });

  it('the closed drawer is hidden from screen readers; opened, its items are named and selectable (BUG-4)', async () => {
    fakeAuth.__signInAs(DUAL);
    await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Vendor Management' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('button', { name: 'Vendor Management', selected: true })).toBeOnTheScreen();
  });

  it('the Results and Account tabs show the menu button too', async () => {
    fakeAuth.__signInAs(DUAL);
    const r = await renderRouter(appRoutes(), { initialUrl: '/results' });
    await waitFor(() => expect(r.getPathname()).toBe('/results'));
    expect(await screen.findByText('Scan Results')).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Open menu' }).length).toBeGreaterThan(0);
  });
});

describe('no app role (AC-11, ci-location-role D4)', () => {
  it.each([
    ['a CCTO user', TEST_CCTO],
    ['an officer-only user', TEST_OFFICER],
    ['an admin-only user', { id: 'admin-test-1', name: 'Test Admin', email: 'admin@example.test', roles: ['admin'] } as StaffUser],
    ['a bare superAdmin', { id: 'sa-only-1', name: 'Test SA', email: 'sa@example.test', roles: ['superAdmin'] } as StaffUser],
  ])('%s is refused at restore and stays on /login, also from /sweepers', async (_label, user) => {
    fakeAuth.__signInAs(user);
    const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    expect(await screen.findByTestId('login-error')).toHaveTextContent(NO_APP_ROLE_MESSAGE);
    expect(r.getPathname()).toBe('/login');
    await act(async () => undefined);
    expect(fakeSweepers.__calls.listDistricts).toBe(0);
  });
});

describe('ciLocation + streetSweeper (ci-location-role AC32)', () => {
  it('lands on CI Location; the drawer lists both modules; Vendor Management opens CI Location and Account only', async () => {
    fakeAuth.__signInAs(CI_SWEEPER);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/ci-location');
    expect(screen.getAllByTestId(/^tab-/).map((t) => t.props.testID)).toEqual(['tab-ci-location', 'tab-account']);

    await fireEvent.press(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = within(screen.getByTestId('modules-drawer'));
    expect(drawer.getByRole('button', { name: 'Vendor Management', selected: true })).toBeOnTheScreen();
    await fireEvent.press(drawer.getByRole('button', { name: 'Street Sweepers' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers'));
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();

    const menus = screen.getAllByRole('button', { name: 'Open menu' });
    await fireEvent.press(menus[menus.length - 1]);
    const again = within(screen.getByTestId('modules-drawer'));
    await fireEvent.press(again.getByRole('button', { name: 'Vendor Management' }));
    await waitFor(() => expect(r.getPathname()).toBe('/ci-location'));
    expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-scanner')).toBeNull();
    expect(screen.queryByTestId('tab-results')).toBeNull();
  });
});
