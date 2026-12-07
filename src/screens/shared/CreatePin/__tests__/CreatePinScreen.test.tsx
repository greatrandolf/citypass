/** UA27: create → confirm the PIN, enroll, and land by role. Synthetic fakes only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { clearActivationDraft, setActivationDraft } from '@/hooks/use-activation-draft';
import { authService, deviceCredentialStore, PinAuthError } from '@/services';
import { PIN_MESSAGES } from '@/utils/pin';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import {
  fakeActivationToken,
  TEST_INSPECTOR,
  TEST_SWEEPER,
  type FakeAuthService,
  type FakeDeviceCredentialStore,
} from '../../../../../jest/fakes';
import { CONFIRM_PIN_TITLE, CREATE_PIN_TITLE, PIN_MISMATCH } from '..';

const fakeAuth = authService as FakeAuthService;
const fakeCredentials = deviceCredentialStore as FakeDeviceCredentialStore;

beforeEach(() => {
  fakeAuth.__reset();
  fakeCredentials.__reset();
  cameraControl.reset();
  clearActivationDraft();
});
afterEach(() => jest.restoreAllMocks());

async function openPin(who = TEST_INSPECTOR, label = 'Inspector') {
  const token = fakeActivationToken(label);
  setActivationDraft({ token, preview: { name: who.name, email: who.email, roles: [...who.roles] } });
  const r = await renderRouter(appRoutes(), { initialUrl: '/activate/pin' });
  expect(await screen.findByText(CREATE_PIN_TITLE)).toBeOnTheScreen();
  return { r, token };
}

async function enterPin(pin: string) {
  const pad = within(screen.getByTestId('pin-pad'));
  for (const digit of pin) await fireEvent.press(pad.getByRole('button', { name: digit }));
}

const next = async () => fireEvent.press(screen.getByTestId('pin-next'));

describe('Create PIN (UA27)', () => {
  it('a weak PIN shows the rule and stays on step 1', async () => {
    await openPin();
    await enterPin('123456');
    expect(screen.getByLabelText('6 of 6 digits entered')).toBeOnTheScreen();
    await next();
    expect(await screen.findByText(PIN_MESSAGES.sequence)).toBeOnTheScreen();
    expect(screen.getByText(CREATE_PIN_TITLE)).toBeOnTheScreen();
    expect(screen.getByLabelText('0 of 6 digits entered')).toBeOnTheScreen();
  });

  it('a mismatch returns to step 1 with "PINs don\'t match. Try again."', async () => {
    await openPin();
    await enterPin('480215');
    await next();
    expect(await screen.findByText(CONFIRM_PIN_TITLE)).toBeOnTheScreen();
    await enterPin('480216');
    await next();
    expect(await screen.findByText(PIN_MISMATCH)).toBeOnTheScreen();
    expect(screen.getByText(CREATE_PIN_TITLE)).toBeOnTheScreen();
  });

  it('the same PIN twice activates; the credential is stored and an inspector lands on the Scanner', async () => {
    const activate = jest.spyOn(authService, 'activateWithPin');
    const { r, token } = await openPin();
    await enterPin('480215');
    await next();
    await enterPin('480215');
    await next();
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
    expect(activate).toHaveBeenCalledWith(token, '480215');
    expect(fakeCredentials.__value()).toMatchObject({ uid: TEST_INSPECTOR.id, deviceId: expect.any(String), deviceSecret: expect.any(String) });
    expect(JSON.stringify(fakeCredentials.__value())).not.toContain('480215');
  });

  // sweeper-mobile-check-in AC-12 / AC-13(b): a Street Sweeper now lands on the route list.
  it('a Street Sweeper lands on /sweepers', async () => {
    const { r } = await openPin(TEST_SWEEPER, 'Sweeper');
    await enterPin('480215');
    await next();
    await enterPin('480215');
    await next();
    expect(await screen.findByTestId('route-list-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/sweepers');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });

  it('activation-invalid from the server shows the message and "Scan again"', async () => {
    jest.spyOn(authService, 'activateWithPin').mockRejectedValueOnce(new PinAuthError('activation-invalid'));
    const { r } = await openPin();
    await enterPin('480215');
    await next();
    await enterPin('480215');
    await next();
    expect(
      await screen.findByText('This activation link has expired or was already used. Ask your administrator for a new one.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Scan again' }));
    await waitFor(() => expect(r.getPathname()).toBe('/activate'));
  });

  it('without a scanned activation it asks to scan first; unsupported devices say so', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/activate/pin' });
    expect(await screen.findByText('Scan your activation QR code first.')).toBeOnTheScreen();
  });

  it('web / no secure storage shows the unsupported message', async () => {
    fakeCredentials.__setSupported(false);
    setActivationDraft({ token: fakeActivationToken('Inspector'), preview: { name: 'Test Inspector', email: 'i@example.test', roles: ['inspector'] } });
    await renderRouter(appRoutes(), { initialUrl: '/activate/pin' });
    expect(await screen.findByText('PIN sign-in is available in the Android app.')).toBeOnTheScreen();
  });
});
