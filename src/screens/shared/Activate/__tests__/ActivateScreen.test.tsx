/**
 * UA26: scan (or paste) the activation QR, check it once, then go to the PIN step with the token in memory.
 * ci-location-role AC24: an account without an app role never reaches the PIN step.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { activationService, authService, NO_APP_ROLE_MESSAGE, PinAuthError, type ActivationPreview } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import {
  activationLink,
  fakeActivationToken,
  fakeQr,
  FAKE_VENDORS,
  type FakeActivationService,
  type FakeAuthService,
  type FakeDeviceCredentialStore,
} from '../../../../../jest/fakes';
import { deviceCredentialStore } from '@/services';
import { NOT_ACTIVATION_LINK, NOT_ACTIVATION_QR } from '..';
import { ACTIVATION_CAMERA_ASK } from '../ActivationScanner';

const fakeAuth = authService as FakeAuthService;
const fakeActivation = activationService as FakeActivationService;
const fakeCredentials = deviceCredentialStore as FakeDeviceCredentialStore;
const TOKEN = fakeActivationToken('Inspector');

beforeEach(() => {
  fakeAuth.__reset();
  fakeCredentials.__reset();
  cameraControl.reset();
});
afterEach(() => jest.restoreAllMocks());

async function openActivate() {
  const r = await renderRouter(appRoutes(), { initialUrl: '/activate' });
  expect(await screen.findByTestId('activation-viewfinder')).toBeOnTheScreen();
  return r;
}

const scan = (data: string) => fireEvent(screen.getByTestId('activation-camera'), 'barcodeScanned', { type: 'qr', data });

describe('Activate screen (UA26)', () => {
  it('a scanned activation QR is checked once (repeats ignored) and opens the PIN step without the token in the URL', async () => {
    let resolve: (p: ActivationPreview) => void = () => undefined;
    const check = jest.spyOn(activationService, 'check').mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const r = await openActivate();
    await scan(activationLink(TOKEN));
    await scan(activationLink(TOKEN));
    await scan(activationLink(TOKEN));
    expect(screen.getByTestId('activation-checking')).toBeOnTheScreen();
    resolve({ name: 'Test Inspector', email: 'inspector@example.test', roles: ['inspector'] });
    await waitFor(() => expect(r.getPathname()).toBe('/activate/pin'));
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith(TOKEN);
    expect(r.getPathnameWithParams()).not.toContain(TOKEN);
    expect(JSON.stringify(r.getSearchParams())).not.toContain(TOKEN);
    expect(await screen.findByText('Create a 6-digit PIN')).toBeOnTheScreen();
  });

  it('a vendor QR is not an activation QR', async () => {
    const check = jest.spyOn(activationService, 'check');
    await openActivate();
    await scan(fakeQr(FAKE_VENDORS[0].id));
    expect(await screen.findByText(NOT_ACTIVATION_QR)).toBeOnTheScreen();
    expect(check).not.toHaveBeenCalled();
  });

  it('pasting a valid link works like scanning; a bad link is refused', async () => {
    const r = await openActivate();
    await fireEvent.changeText(screen.getByLabelText('Or paste the activation link'), 'https://portal.example.test/activate?token=x');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(NOT_ACTIVATION_LINK)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Or paste the activation link'), activationLink(TOKEN));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(r.getPathname()).toBe('/activate/pin'));
    expect(await screen.findByText(/For Test Inspector/)).toBeOnTheScreen();
  });

  it('an expired or used token shows the server message and stays', async () => {
    fakeActivation.__failNext(new PinAuthError('activation-invalid'));
    const r = await openActivate();
    await scan(activationLink(TOKEN));
    expect(await screen.findByText('This activation link has expired or was already used. Ask your administrator for a new one.')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/activate');
  });

  it('asks for the camera permission when it is undetermined', async () => {
    cameraControl.setPermission({ granted: false, status: 'undetermined' });
    await renderRouter(appRoutes(), { initialUrl: '/activate' });
    expect(await screen.findByText(ACTIVATION_CAMERA_ASK)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Allow camera' }));
    expect(cameraControl.requestPermission).toHaveBeenCalled();
    expect(await screen.findByTestId('activation-camera')).toBeOnTheScreen();
  });

  it('is reachable from the login screen when the phone is not enrolled', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await fireEvent.press(await screen.findByRole('link', { name: 'Activate account' }));
    await waitFor(() => expect(r.getPathname()).toBe('/activate'));
  });
});

describe('app role (ci-location-role AC24)', () => {
  it('an officer-only activation shows the no-app-role banner; the PIN step is never reached', async () => {
    const activate = jest.spyOn(authService, 'activateWithPin');
    const r = await openActivate();
    await scan(activationLink(fakeActivationToken('Officer')));
    expect(await screen.findByTestId('activate-error')).toHaveTextContent(NO_APP_ROLE_MESSAGE);
    expect(r.getPathname()).toBe('/activate');
    expect(screen.queryByText('Create a 6-digit PIN')).toBeNull();
    expect(activate).not.toHaveBeenCalled();
  });

  it('a CI-only activation reaches the PIN step and, after the PIN, lands on /ci-location', async () => {
    const r = await openActivate();
    await scan(activationLink(fakeActivationToken('Ci')));
    await waitFor(() => expect(r.getPathname()).toBe('/activate/pin'));
    expect(await screen.findByText('Create a 6-digit PIN')).toBeOnTheScreen();
    const enter = async (pin: string) => {
      const pad = within(screen.getByTestId('pin-pad'));
      for (const digit of pin) await fireEvent.press(pad.getByRole('button', { name: digit }));
      await fireEvent.press(screen.getByTestId('pin-next'));
    };
    await enter('480215');
    expect(await screen.findByText('Confirm your PIN')).toBeOnTheScreen();
    await enter('480215');
    expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/ci-location');
  });
});
