/** UA31: role-based routing in the Verifier. Synthetic fake sessions only. */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { cameraControl } from '../../../jest/fakes/camera';
import { TEST_CCTO, TEST_INSPECTOR, TEST_OFFICER, TEST_SWEEPER, type FakeAuthService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const NO_MODULES = 'No modules available yet';

beforeEach(() => {
  fakeAuth.__reset();
  cameraControl.reset();
});

describe('Verifier role routing (UA31)', () => {
  const ADMIN_ONLY = { id: 'admin-test-1', name: 'Test Admin', email: 'admin@example.test', roles: ['admin' as const] };
  const LIMITED = [
    ['a CCTO user', TEST_CCTO],
    ['an admin-only user', ADMIN_ONLY],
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

  it.each(LIMITED.flatMap(([label, user]) => URLS.map((url) => [label, url, user] as const)))(
    '%s opening %s is sent to /home and cannot reach the Scanner tabs',
    async (_label, url, user) => {
      fakeAuth.__signInAs(user);
      const r = await renderRouter(appRoutes(), { initialUrl: url });
      expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
      expect(r.getPathname()).toBe('/home');
      expect(screen.queryByTestId('viewfinder')).toBeNull();
      expect(screen.queryByTestId('tab-scanner')).toBeNull();
    },
  );

  it('the home screen shows the roles and signs out', async () => {
    // sweeper-mobile-check-in: a Street Sweeper no longer lands here, so a CCTO user shows the home.
    fakeAuth.__signInAs(TEST_CCTO);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(screen.getByText('Test Ccto')).toBeOnTheScreen();
    expect(screen.getByLabelText('Role: CCTO Personnel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(fakeAuth.__persisted()).toBeNull();
  });

  it.each([
    ['an inspector', TEST_INSPECTOR],
    ['an officer', TEST_OFFICER],
  ])('%s still lands on the Scanner', async (_label, user) => {
    fakeAuth.__signInAs(user);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });
});

describe('Super Admin and Admin tiers (UA55, Amendment A)', () => {
  const ALL = ['inspector', 'officer', 'streetSweeper', 'ccto', 'admin', 'superAdmin'] as const;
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
  ])('%s is sent to /home', async (_label, staff) => {
    fakeAuth.__signInAs(staff);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByText(NO_MODULES)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/home');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });
});
