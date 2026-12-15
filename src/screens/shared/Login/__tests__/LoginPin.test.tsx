/** UA29 and ci-location-role AC25: Login PIN mode on an enrolled phone. Synthetic fakes only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, deviceCredentialStore, NO_APP_ROLE_MESSAGE } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { TEST_INSPECTOR, TEST_OFFICER, type FakeAuthService, type FakeDeviceCredentialStore } from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeCredentials = deviceCredentialStore as FakeDeviceCredentialStore;
const PIN = '480215';

beforeEach(() => {
  fakeAuth.__reset();
  fakeCredentials.__reset();
  cameraControl.reset();
});
afterEach(() => jest.restoreAllMocks());

async function openEnrolled() {
  fakeAuth.__enroll(TEST_INSPECTOR, PIN);
  const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
  expect(await screen.findByText('Welcome back, Test Inspector')).toBeOnTheScreen();
  return r;
}

async function signInWith(pin: string) {
  const pad = within(screen.getByTestId('pin-pad'));
  for (const d of pin) await fireEvent.press(pad.getByRole('button', { name: d }));
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
}

describe('Login PIN mode (UA29)', () => {
  it('shows the PIN pad instead of the email form, and signs in with the right PIN', async () => {
    const r = await openEnrolled();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Activate account' })).toBeNull();
    await signInWith(PIN);
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });

  it('a wrong PIN shows the attempts left', async () => {
    await openEnrolled();
    await signInWith('135790');
    expect(await screen.findByText('Incorrect PIN. 4 attempts left.')).toBeOnTheScreen();
    await signInWith('135790');
    expect(await screen.findByText('Incorrect PIN. 3 attempts left.')).toBeOnTheScreen();
  });

  it('a locked phone shows the lockout message', async () => {
    await openEnrolled();
    fakeAuth.__setDeviceStatus('locked');
    await signInWith(PIN);
    expect(await screen.findByText('Too many wrong PINs. Ask your administrator for a new activation QR.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  it('a revoked phone falls back to the email form with a notice', async () => {
    await openEnrolled();
    fakeAuth.__setDeviceStatus('revoked');
    await signInWith(PIN);
    expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This phone is no longer set up. Ask your administrator for a new activation QR.',
    );
    expect(fakeCredentials.__value()).toBeNull();
    expect(screen.getByRole('link', { name: 'Activate account' })).toBeOnTheScreen();
  });

  it('"Use email and password instead" shows the existing form, and "Use PIN instead" goes back', async () => {
    await openEnrolled();
    await fireEvent.press(screen.getByRole('button', { name: 'Use email and password instead' }));
    expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
    expect(screen.getByText('Use your Cebu City inspector account.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Use PIN instead' }));
    expect(await screen.findByText('Welcome back, Test Inspector')).toBeOnTheScreen();
  });

  it('"Remove this account from this phone" asks first, then clears the credential', async () => {
    await openEnrolled();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove this account from this phone' }));
    expect(screen.getByText('Remove Test Inspector from this phone?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(fakeCredentials.__value()).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove this account from this phone' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(fakeCredentials.__value()).toBeNull());
    expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Activate account' })).toBeOnTheScreen();
  });

  it('without a credential the existing form shows plus an "Activate account" link', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByLabelText('Email')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Activate account' })).toBeOnTheScreen();
    expect(screen.queryByText(/Welcome back/)).toBeNull();
  });
});

describe('no app role (ci-location-role AC25)', () => {
  it('a correct PIN for an account without an app role shows the message and keeps the enrolled phone', async () => {
    fakeAuth.__enroll(TEST_OFFICER, PIN);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByText('Welcome back, Test Officer')).toBeOnTheScreen();
    await signInWith(PIN);
    expect(await screen.findByText(NO_APP_ROLE_MESSAGE)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(await authService.enrolledAccount()).toEqual({ name: TEST_OFFICER.name, email: TEST_OFFICER.email });
    expect(fakeCredentials.__value()).not.toBeNull();
    expect(screen.getByText('Welcome back, Test Officer')).toBeOnTheScreen();
  });
});
