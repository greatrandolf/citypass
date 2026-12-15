/** ci-location-role AC34: the Account tab for each kind of app user. Synthetic fake sessions only. */
import { renderRouter, screen } from 'expo-router/testing-library';

import { authService } from '@/services';
import { CI_ONLY_SIGN_OUT_TEXT, SCANNER_SIGN_OUT_TEXT, SWEEPER_SIGN_OUT_TEXT } from '@/screens/scanner/Account/AccountScreen';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_CI, TEST_INSPECTOR, TEST_SWEEPER, type FakeAuthService } from '../../../../../jest/fakes';

jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => true,
}));

const fakeAuth = authService as FakeAuthService;

beforeEach(() => fakeAuth.__reset());

it('a CI-only user sees the Credit Investigation Location badge and that nothing is kept on sign-out', async () => {
  fakeAuth.__signInAs(TEST_CI);
  await renderRouter(appRoutes(), { initialUrl: '/account' });
  expect(await screen.findByTestId('account-card')).toBeOnTheScreen();
  expect(screen.getByLabelText('Role: Credit Investigation Location')).toBeOnTheScreen();
  expect(screen.getByTestId('sign-out-note')).toHaveTextContent(CI_ONLY_SIGN_OUT_TEXT);
  expect(CI_ONLY_SIGN_OUT_TEXT).toBe('Signing out keeps nothing on this phone.');
});

it('an inspector keeps the scan-results text', async () => {
  fakeAuth.__signInAs(TEST_INSPECTOR);
  await renderRouter(appRoutes(), { initialUrl: '/account' });
  expect(await screen.findByTestId('sign-out-note')).toHaveTextContent(SCANNER_SIGN_OUT_TEXT);
});

it('a street sweeper keeps the check-ins text', async () => {
  fakeAuth.__signInAs(TEST_SWEEPER);
  await renderRouter(appRoutes(), { initialUrl: '/sweepers/account' });
  expect(await screen.findByTestId('sign-out-note')).toHaveTextContent(SWEEPER_SIGN_OUT_TEXT);
});
