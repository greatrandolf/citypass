/** UA31 and ci-location-role AC26, AC30, AC31: role-based routing in the Verifier. Synthetic fake sessions only. */
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { authService, NO_APP_ROLE_MESSAGE, scanService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { cameraControl } from '../../../jest/fakes/camera';
import { TEST_CCTO, TEST_CI, TEST_INSPECTOR, TEST_OFFICER, TEST_SWEEPER, type FakeAuthService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const NO_MODULES = 'No modules available yet';

beforeEach(() => {
  fakeAuth.__reset();
  cameraControl.reset();
});

describe('Verifier role routing (UA31, ci-location-role)', () => {
  const ADMIN_ONLY = { id: 'admin-test-1', name: 'Test Admin', email: 'admin@example.test', roles: ['admin' as const] };
  // ci-location-role D4 / Q2: accounts without an app role (officer, CCTO, admin only) are refused.
  const REFUSED = [
    ['a CCTO user', TEST_CCTO],
    ['an admin-only user', ADMIN_ONLY],
    ['an officer-only user', TEST_OFFICER],
  ] as const;
  const URLS = ['/', '/results', '/account', '/result/scan-1'];

  // sweeper-mobile-check-in AC-13(a): a Street Sweeper now has the Street Sweepers module.
  it.each(URLS)('a Street Sweeper opening %s is sent to /sweepers and cannot reach the Scanner tabs', async (url) => {
    fakeAuth.__signInAs(TEST_SWEEPER);
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
    expect(screen.queryByTestId('tab-scanner')).toBeNull();
  });

  it.each(REFUSED.flatMap(([label, user]) => URLS.map((url) => [label, url, user] as const)))(
    'AC26: %s with a persisted session opening %s restores to /login with the no-app-role notice',
    async (_label, url, user) => {
      fakeAuth.__signInAs(user);
      const r = await renderRouter(appRoutes(), { initialUrl: url });
      expect(await screen.findByTestId('login-error')).toHaveTextContent(NO_APP_ROLE_MESSAGE);
      expect(r.getPathname()).toBe('/login');
      expect(screen.queryByText(NO_MODULES)).toBeNull();
      expect(screen.queryByTestId('viewfinder')).toBeNull();
      expect(screen.queryByTestId('tab-scanner')).toBeNull();
      expect(fakeAuth.__persisted()).toBeNull();
    },
  );

  it('the defensive /home fallback still shows the roles and signs out', async () => {
    // Sign-in refuses these accounts now; an external session change is the only way here.
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('login-card')).toBeOnTheScreen();
    await act(async () => fakeAuth.__emitSessionChange({ user: { ...TEST_CCTO }, issuedAt: new Date().toISOString() }));
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(screen.getByText('Test Ccto')).toBeOnTheScreen();
    expect(screen.getByLabelText('Role: CCTO Personnel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(fakeAuth.__persisted()).toBeNull();
  });

  it('an inspector still lands on the Scanner', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });

  it.each(['/', '/results', '/result/scan-1', '/vendor/scan-1'])(
    'AC30: a CI-only user opening %s ends on /ci-location; no viewfinder, scan or report call',
    async (url) => {
      fakeAuth.__signInAs(TEST_CI);
      const verify = jest.spyOn(scanService, 'verifyQr');
      const record = jest.spyOn(scanService, 'recordAction');
      const r = await renderRouter(appRoutes(), { initialUrl: url });
      expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
      await waitFor(() => expect(r.getPathname()).toBe('/ci-location'));
      expect(screen.queryByTestId('scanner-screen')).toBeNull();
      expect(screen.queryByTestId('tab-scanner')).toBeNull();
      expect(verify).not.toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
      verify.mockRestore();
      record.mockRestore();
    },
  );

  it('AC31: an inspector-only user opening /ci-location ends on / and never sees the CI screen', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/ci-location' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(screen.queryByTestId('ci-location-screen')).toBeNull();
    expect(screen.queryByTestId('tab-ci-location')).toBeNull();
  });
});

describe('Super Admin and Admin tiers (UA55, Amendment A)', () => {
  const ALL = ['inspector', 'ciLocation', 'officer', 'streetSweeper', 'ccto', 'admin', 'superAdmin'] as const;
  const user = (id: string, roles: readonly (typeof ALL)[number][]) => ({ id, name: `Test ${id}`, email: `${id}@example.test`, roles: [...roles] });

  it.each([
    ['an expanded Super Admin', user('superadmin-test-1', ALL)],
    ['an Admin with inspector', user('admin-insp-test-1', ['inspector', 'admin'])],
  ])('%s reaches the Scanner tabs', async (_label, staff) => {
    fakeAuth.__signInAs(staff);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });

  // sweeper-mobile-check-in AC-13(a): an Admin of street sweepers now has the Street Sweepers module.
  it('an Admin of street sweepers is sent to /sweepers', async () => {
    fakeAuth.__signInAs(user('admin-sweeper-test-1', ['streetSweeper', 'admin']));
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });

  it.each([
    ['a bare { superAdmin } account', user('superadmin-only-test-1', ['superAdmin'])],
  ])('%s is refused (no app role) and stays on /login', async (_label, staff) => {
    fakeAuth.__signInAs(staff);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('login-error')).toHaveTextContent(NO_APP_ROLE_MESSAGE);
    expect(r.getPathname()).toBe('/login');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });
});
