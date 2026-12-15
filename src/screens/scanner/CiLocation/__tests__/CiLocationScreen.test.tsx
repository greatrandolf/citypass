/**
 * ci-location-verification AC3, AC5–AC11, AC13–AC18, AC20–AC23 and Addendum A (A1–A6, the full-screen
 * store camera): the CI Location tab. ci-location-role AC33: the tab needs `ciLocation`, so the
 * session is a CI-only account (no `inspector`). Synthetic data only.
 */
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert, Linking, type AlertButton } from 'react-native';

import { authService, CI_LOCATION_RATIONALE, CiLocationError, ciLocationService, deletePhoto } from '@/services';
import { AuthProvider } from '@/hooks/use-auth';
import { CI_NO_ROLE, CI_NOT_CITYPASS, CiLocationScreen } from '@/screens/scanner/CiLocation/CiLocationScreen';
import { CI_POSITION_MESSAGES } from '@/screens/scanner/CiLocation/PositionPanel';
import { STORE_CAMERA_HINT } from '@/screens/scanner/CiLocation/StoreCamera';
import { STORE_PHOTO_FAILED } from '@/screens/scanner/CiLocation/StorePhotoPanel';
import { PRINTED_ID_TITLE } from '@/screens/scanner/Scanner/PrintedIdCard';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { locationControl, locationModule, type FakeFix } from '../../../../../jest/fakes/location';
import { textRecognitionControl, textRecognitionModule } from '../../../../../jest/fakes/text-recognition';
import {
  fakeQr,
  FAKE_VENDORS,
  TEST_CI,
  TEST_INSPECTOR,
  type FakeAuthService,
  type FakeCiLocationService,
} from '../../../../../jest/fakes';

jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => true,
}));

const fakeAuth = authService as FakeAuthService;
const fakeCi = ciLocationService as FakeCiLocationService;
const VALID = FAKE_VENDORS[0];
const PIN = { lat: 10.2934, lng: 123.9012 };
/** 420 m north of PIN (backend haversine: 419.98 m). */
const FAR = { lat: 10.297177, lng: 123.9012 };
const PHOTO_1 = 'file:///cache/Camera/store-1.jpg';
const PHOTO_2 = 'file:///cache/Camera/store-2.jpg';

let alertSpy: jest.SpyInstance;

beforeEach(() => {
  fakeAuth.__reset();
  fakeCi.__reset();
  cameraControl.reset();
  textRecognitionControl.reset();
  fakeAuth.__signInAs(TEST_CI);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  // Each photo gets its own file (store-1.jpg, store-2.jpg, …). mockReset also drops queued values.
  let shot = 0;
  cameraControl.takePictureAsync.mockReset();
  cameraControl.takePictureAsync.mockImplementation(async () => ({ uri: `file:///cache/Camera/store-${++shot}.jpg`, width: 1200, height: 1600 }));
});
afterEach(() => jest.restoreAllMocks());

async function openCi() {
  const r = await renderRouter(appRoutes(), { initialUrl: '/ci-location' });
  expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
  return r;
}

async function scan(data: string) {
  await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data });
}

async function scanVendor(data: string) {
  await scan(data);
  expect(await screen.findByTestId('ci-vendor-panel')).toBeOnTheScreen();
  // Granted by default: no rationale; the watch starts.
  await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
}

async function emit(fix: FakeFix) {
  await act(async () => locationControl.emit(fix));
}

/** Opens the full-screen store camera and waits for its live preview. */
async function openCamera() {
  await fireEvent.press(screen.getByText('Take storefront photo'));
  expect(await screen.findByTestId('ci-camera-full')).toBeOnTheScreen();
  await fireEvent(await screen.findByTestId('camera'), 'cameraReady');
}

/** Shutter, then the full-screen review. */
async function shoot() {
  await fireEvent.press(screen.getByTestId('ci-shutter'));
  expect(await screen.findByTestId('ci-photo-review')).toBeOnTheScreen();
}

async function takePhoto() {
  await openCamera();
  await shoot();
  await fireEvent.press(screen.getByTestId('ci-use-photo'));
  expect(await screen.findByTestId('ci-store-photo')).toBeOnTheScreen();
}

/** Presses the button of the last Alert with `text`. */
async function pressAlert(text: string) {
  const buttons = (alertSpy.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  const button = buttons.find((b) => b.text === text);
  if (!button) throw new Error(`No "${text}" button`);
  await act(async () => button.onPress?.());
}

describe('gating (AC3, ci-location-role AC33)', () => {
  it('rendered directly for a session without ciLocation (inspector only): a message; no camera, no location request', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    // The tab is hidden for this user, so the screen is mounted on its own (defence in depth).
    await renderRouter(
      {
        _layout: () => (
          <AuthProvider>
            <Slot />
          </AuthProvider>
        ),
        index: () => <CiLocationScreen />,
      },
      { initialUrl: '/' },
    );
    expect(await screen.findByTestId('ci-no-role')).toBeOnTheScreen();
    await waitFor(() => expect(fakeAuth.__persisted()?.user.id).toBe(TEST_INSPECTOR.id));
    expect(screen.getByText(CI_NO_ROLE)).toBeOnTheScreen();
    expect(CI_NO_ROLE).toBe('CI Location is for Credit Investigation Location accounts.');
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.queryByTestId('viewfinder')).toBeNull();
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
  });

  it('a ciLocation-only session (no inspector) gets the full CI flow', async () => {
    await openCi();
    expect(screen.queryByTestId('ci-no-role')).toBeNull();
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });
});

describe('scan and vendor', () => {
  it('a non-CityPass QR shows a message without a server call; no OCR or printed-ID step ever (AC5)', async () => {
    textRecognitionControl.setSupported(true);
    await openCi();
    await scan('https://example.test/menu');
    expect(await screen.findByText(CI_NOT_CITYPASS)).toBeOnTheScreen();
    expect(fakeCi.__calls.lookup).toEqual([]);
    await scanVendor(fakeQr(VALID.id));
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
    expect(screen.queryByTestId('card-guide')).toBeNull();
    expect(textRecognitionModule.readCardPhoto).not.toHaveBeenCalled();
    expect(cameraControl.takePictureAsync).not.toHaveBeenCalled();
  });

  it('a vendor without a pin (public link form): photo, ID, name, association, "No verified location yet", Save location (AC6)', async () => {
    await openCi();
    await scan(`https://any-host.example.test/v#${fakeQr(VALID.id)}`);
    expect(await screen.findByTestId('ci-vendor-panel')).toBeOnTheScreen();
    expect(fakeCi.__calls.lookup).toEqual([fakeQr(VALID.id)]);
    expect(screen.getByTestId('vendor-photo')).toBeOnTheScreen();
    expect(screen.getByText(VALID.id)).toBeOnTheScreen();
    expect(screen.getByText(VALID.fullName)).toBeOnTheScreen();
    expect(screen.getByText(VALID.associationName)).toBeOnTheScreen();
    expect(screen.getByTestId('ci-pin-text')).toHaveTextContent('No verified location yet');
    expect(screen.queryByTestId('ci-pin-maps')).toBeNull();
    expect(screen.getByTestId('ci-save')).toHaveTextContent('Save location');
  });

  it('shows "Looking up vendor…" while the lookup runs', async () => {
    await openCi();
    const hold = fakeCi.__hold();
    await scan(fakeQr(VALID.id));
    expect(await screen.findByText('Looking up vendor…')).toBeOnTheScreen();
    await act(async () => hold.release());
    expect(await screen.findByTestId('ci-vendor-panel')).toBeOnTheScreen();
  });

  it('a portal pin: "Set in portal · lat, lng", Open in Maps with 6 decimals, Update location (AC7, AC14)', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    fakeCi.__setPin(VALID.id, { location: PIN, source: 'portal', verification: null });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    expect(screen.getByTestId('ci-pin-text')).toHaveTextContent('Set in portal · 10.293400, 123.901200');
    expect(screen.getByTestId('ci-save')).toHaveTextContent('Update location');
    await fireEvent.press(screen.getByTestId('ci-pin-maps'));
    expect(openURL).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=10.293400,123.901200');
  });

  it('an on-site pin: "Verified on site by <name> on <date> · ±<n> m" and Update location (AC8)', async () => {
    fakeCi.__setPin(VALID.id, {
      location: PIN,
      source: 'on-site',
      verification: { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12 },
    });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    expect(screen.getByTestId('ci-pin-text')).toHaveTextContent('Verified on site by Ana Cruz on 14 Dec 2026 · ±12 m', { exact: false });
    expect(screen.getByTestId('ci-save')).toHaveTextContent('Update location');
  });

  it.each([
    [FAKE_VENDORS[2].id, "This vendor is deactivated. The location can't be changed."],
    [FAKE_VENDORS[3].id, "This ID card was replaced. Scan the vendor's current card."],
    ['CEB-VND-2026-9999', 'This QR is not registered to a vendor.'],
  ])('a refused lookup (%s) shows its message, no position or photo step; Scan another vendor returns (AC9)', async (id, message) => {
    await openCi();
    await scan(fakeQr(id));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByTestId('ci-position-panel')).toBeNull();
    expect(screen.queryByTestId('ci-photo-panel')).toBeNull();
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Scan another vendor'));
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    expect(screen.queryByText(message)).toBeNull();
  });

  it.each([
    ['network', 'No connection. CI Location needs the internet — connect and try again.'],
    ['server', 'Could not look up the vendor. Try again.'],
  ] as const)('a lookup that fails (%s) offers Try again, which repeats the same QR without a re-scan', async (code, message) => {
    await openCi();
    fakeCi.__failNext(new CiLocationError(code));
    await scan(fakeQr(VALID.id));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.getByText('Scan another vendor')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ci-lookup-retry'));
    expect(await screen.findByTestId('ci-vendor-panel')).toBeOnTheScreen();
    expect(fakeCi.__calls.lookup).toEqual([fakeQr(VALID.id), fakeQr(VALID.id)]);
    expect(screen.queryByText(message)).toBeNull();
  });
});

describe('position', () => {
  it('undetermined: the CI rationale shows before the system request (AC10)', async () => {
    locationControl.setPermission({ status: 'undetermined', canAskAgain: true });
    await openCi();
    await scan(fakeQr(VALID.id));
    await screen.findByTestId('ci-vendor-panel');
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith(CI_LOCATION_RATIONALE.title, CI_LOCATION_RATIONALE.message, expect.any(Array), expect.anything()));
    expect(CI_LOCATION_RATIONALE.title).toBe("Verify the vendor's store location");
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await pressAlert('Continue');
    await waitFor(() => expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
  });

  it('already granted: no Alert (AC10)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('80 m: waiting and disabled; 12 m: accuracy and coordinates, enabled once a photo exists (AC11)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ lat: 10.2934, lng: 123.9012, accuracy: 80 });
    expect(screen.getByTestId('ci-position-waiting')).toHaveTextContent('Waiting for a better GPS fix (±80 m)');
    expect(screen.getByTestId('ci-save')).toBeDisabled();
    await emit({ lat: 10.29341, lng: 123.90122, accuracy: 12 });
    expect(screen.getByTestId('ci-position-accuracy')).toHaveTextContent('Accuracy ± 12 m');
    expect(screen.getByTestId('ci-position-coords')).toHaveTextContent('10.293410, 123.901220');
    expect(screen.getByTestId('ci-save')).toBeDisabled();
    expect(screen.getByTestId('ci-save-reason')).toHaveTextContent('Take a storefront photo first.');
    await takePhoto();
    expect(screen.getByTestId('ci-save')).toBeEnabled();
    expect(screen.queryByTestId('ci-save-reason')).toBeNull();
  });

  it('a mocked fix is refused with its message', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ lat: 10.2934, lng: 123.9012, accuracy: 5, mocked: true });
    expect(screen.getByTestId('ci-position-waiting')).toHaveTextContent('Turn off mock-location apps to verify a location.');
    expect(screen.getByTestId('ci-save')).toBeDisabled();
  });

  it.each([
    ['denied', () => locationControl.setRequestResult({ status: 'denied', canAskAgain: false }), CI_POSITION_MESSAGES.denied],
    ['coarse', () => locationControl.setRequestResult({ android: { accuracy: 'coarse' } }), CI_POSITION_MESSAGES.coarse],
    ['services off', () => locationControl.setServicesEnabled(false), CI_POSITION_MESSAGES.servicesOff],
  ])('%s: the message with a way out shows and saving is impossible (AC13)', async (_label, arrange, message) => {
    arrange();
    await openCi();
    await scan(fakeQr(VALID.id));
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByText('Open settings') ?? screen.queryByText('Try again')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-save')).toBeDisabled();
    expect(locationControl.activeWatches()).toBe(0);
  });

  it('Open in Maps for the captured fix uses 6 decimals (AC14)', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ lat: 10.29341234, lng: 123.9, accuracy: 9 });
    await fireEvent.press(screen.getByTestId('ci-position-maps'));
    expect(openURL).toHaveBeenCalledWith('https://www.google.com/maps/search/?api=1&query=10.293412,123.900000');
  });

  it('losing focus removes every watch and unmounts the camera; unmount too (AC15)', async () => {
    const r = await openCi();
    await scanVendor(fakeQr(VALID.id));
    await fireEvent.press(screen.getByText('Take storefront photo'));
    expect(screen.getByTestId('camera')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tab-account'));
    await waitFor(() => expect(locationControl.activeWatches()).toBe(0));
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-ci-location'));
    await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    await act(async () => {
      await r.unmount();
    });
    expect(locationControl.activeWatches()).toBe(0);
  });
});

describe('photo and save', () => {
  it('Take storefront photo opens the store camera, takes a picture, panel Retake deletes the previous file (AC16)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    // No QR scanning while taking the photo: the store camera has no barcode handler and no ID frame.
    expect(screen.getByTestId('camera').props.onBarcodeScanned).toBeUndefined();
    expect(screen.queryByTestId('id-frame')).toBeNull();
    await shoot();
    await fireEvent.press(screen.getByTestId('ci-use-photo'));
    expect(await screen.findByTestId('ci-store-photo')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    expect(cameraControl.takePictureAsync).toHaveBeenCalledWith({ quality: 0.8 });
    expect(screen.getByText('Retake')).toBeOnTheScreen();
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByText('Retake'));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    await fireEvent(await screen.findByTestId('camera'), 'cameraReady');
    await shoot();
    await fireEvent.press(screen.getByTestId('ci-use-photo'));
    expect(await screen.findByTestId('ci-store-photo')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(2);
    // The new photo is kept, only the replaced one was deleted.
    expect(deletePhoto).toHaveBeenCalledTimes(1);
    expect(deletePhoto).not.toHaveBeenCalledWith(PHOTO_2);
  });

  it('no pin: Save location sends one call without confirmation; "Location saved", verified by me, photo deleted (AC17)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ lat: 10.29340049, lng: 123.9012, accuracy: 11.5 });
    await takePhoto();
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('Location saved')).toBeOnTheScreen();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(fakeCi.__calls.save).toEqual([
      { token: fakeQr(VALID.id), lat: 10.29340049, lng: 123.9012, accuracyM: 11.5, photoUri: PHOTO_1, expectedLocation: null },
    ]);
    expect(screen.getByTestId('ci-pin-text')).toHaveTextContent(`Verified on site by ${TEST_CI.name}`, { exact: false });
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(screen.queryByTestId('ci-store-photo')).toBeNull();
    expect(screen.getByTestId('ci-save')).toHaveTextContent('Update location');
  });

  it('a pin 420 m away: Update asks "Move pin 420 m…"; Cancel sends nothing; Move pin sends the shown pin (AC18)', async () => {
    fakeCi.__setPin(VALID.id, { location: PIN, source: 'portal', verification: null });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...FAR, accuracy: 8 });
    await takePhoto();
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(alertSpy).toHaveBeenCalledWith('Update location', 'Move pin 420 m from the current location?', expect.any(Array));
    await pressAlert('Cancel');
    expect(fakeCi.__calls.save).toEqual([]);
    await fireEvent.press(screen.getByTestId('ci-save'));
    await pressAlert('Move pin');
    expect(await screen.findByText('Location updated')).toBeOnTheScreen();
    expect(fakeCi.__calls.save).toHaveLength(1);
    expect(fakeCi.__calls.save[0]).toMatchObject({ expectedLocation: '10.293400,123.901200', lat: FAR.lat, lng: FAR.lng });
  });

  it('Move pin sends the latest fix, not the one from when Update location was pressed', async () => {
    fakeCi.__setPin(VALID.id, { location: PIN, source: 'portal', verification: null });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...FAR, accuracy: 8 });
    await takePhoto();
    await fireEvent.press(screen.getByTestId('ci-save'));
    // The inspector walks on while the confirmation is open.
    const LATER = { lat: 10.2975, lng: 123.9014 };
    await emit({ ...LATER, accuracy: 6 });
    await pressAlert('Move pin');
    expect(await screen.findByText('Location updated')).toBeOnTheScreen();
    expect(fakeCi.__calls.save).toHaveLength(1);
    expect(fakeCi.__calls.save[0]).toMatchObject({ lat: LATER.lat, lng: LATER.lng, accuracyM: 6 });
  });

  it('Move pin with a fix that became too inaccurate sends nothing and shows the waiting reason', async () => {
    fakeCi.__setPin(VALID.id, { location: PIN, source: 'portal', verification: null });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...FAR, accuracy: 8 });
    await takePhoto();
    await fireEvent.press(screen.getByTestId('ci-save'));
    await emit({ ...FAR, accuracy: 80 });
    await pressAlert('Move pin');
    expect(fakeCi.__calls.save).toEqual([]);
    expect(screen.getByTestId('ci-save')).toBeDisabled();
    expect(screen.getByTestId('ci-save-reason')).toHaveTextContent('Waiting for a better GPS fix (±80 m)');
  });

  it('Move pin after the fix went stale (confirmation open > 30 s) sends nothing and shows the waiting reason', async () => {
    fakeCi.__setPin(VALID.id, { location: PIN, source: 'portal', verification: null });
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    const t0 = Date.now();
    await emit({ ...FAR, accuracy: 8, timestamp: t0 });
    await takePhoto();
    await fireEvent.press(screen.getByTestId('ci-save'));
    jest.spyOn(Date, 'now').mockReturnValue(t0 + 31_000);
    await pressAlert('Move pin');
    expect(fakeCi.__calls.save).toEqual([]);
    await waitFor(() => expect(screen.getByTestId('ci-save-reason')).toHaveTextContent('Waiting for a new GPS fix'), { timeout: 2500 });
    expect(screen.getByTestId('ci-save')).toBeDisabled();
  });

  it('a server failure on save shows the generic message, keeps the inputs, and a retry succeeds', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await takePhoto();
    fakeCi.__failNext(new CiLocationError('server'));
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('Could not save the location. Try again.')).toBeOnTheScreen();
    expect(screen.queryByText('No connection. CI Location needs the internet — connect and try again.')).toBeNull();
    expect(screen.getByTestId('ci-store-photo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('Location saved')).toBeOnTheScreen();
  });

  it('Scan another vendor is disabled while the storefront photo is being taken', async () => {
    let finish: ((photo: { uri: string; width: number; height: number }) => void) | undefined;
    cameraControl.takePictureAsync.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-shutter'));
    expect(screen.getByTestId('ci-scan-another')).toBeDisabled();
    await act(async () => finish?.({ uri: PHOTO_1, width: 1200, height: 1600 }));
    expect(await screen.findByTestId('ci-photo-review')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-scan-another')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('ci-use-photo'));
    expect(await screen.findByTestId('ci-store-photo')).toBeOnTheScreen();
  });

  it('a photo that arrives after the flow is gone is deleted, not kept', async () => {
    let finish: ((photo: { uri: string; width: number; height: number }) => void) | undefined;
    cameraControl.takePictureAsync.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const r = await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-shutter'));
    await act(async () => {
      await r.unmount();
    });
    expect(deletePhoto).not.toHaveBeenCalled();
    await act(async () => finish?.({ uri: PHOTO_1, width: 1200, height: 1600 }));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
  });

  it('a network failure keeps the photo and vendor; pressing again retries (AC20)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await takePhoto();
    fakeCi.__failNext(new CiLocationError('network'));
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('No connection. CI Location needs the internet — connect and try again.')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-store-photo')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-vendor-panel')).toBeOnTheScreen();
    expect(deletePhoto).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('Location saved')).toBeOnTheScreen();
    expect(fakeCi.__calls.save).toHaveLength(2);
  });

  it('location-changed reloads the vendor and shows the message with the new pin (AC21)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await takePhoto();
    fakeCi.__setPin(VALID.id, { location: { lat: 10.3, lng: 123.9 }, source: 'portal', verification: null });
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByText('The location was changed by someone else. Check it and try again.')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-pin-text')).toHaveTextContent('Set in portal · 10.300000, 123.900000');
    expect(screen.getByTestId('ci-save')).toHaveTextContent('Update location');
    expect(fakeCi.__calls.lookup).toHaveLength(2);
  });

  it.each(['unauthenticated', 'permission-denied'])('%s signs out with the not-authorized message (AC22)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await takePhoto();
    fakeCi.__failNext(new CiLocationError('not-authorized'));
    await fireEvent.press(screen.getByTestId('ci-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass scanner.');
  });

  it('double-tapping Save makes exactly one call (AC23)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await takePhoto();
    const hold = fakeCi.__hold();
    const save = screen.getByTestId('ci-save');
    await fireEvent.press(save);
    await fireEvent.press(save);
    await act(async () => hold.release());
    expect(await screen.findByText('Location saved')).toBeOnTheScreen();
    expect(fakeCi.__calls.save).toHaveLength(1);
  });

  it('Scan another vendor deletes the photo and returns to the viewfinder; unmount deletes a kept photo', async () => {
    const r = await openCi();
    await scanVendor(fakeQr(VALID.id));
    await takePhoto();
    await fireEvent.press(screen.getByText('Scan another vendor'));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
    // Another vendor (the same QR again is ignored for 3 s by the scan gate).
    await scanVendor(fakeQr(FAKE_VENDORS[1].id));
    await takePhoto();
    await act(async () => {
      await r.unmount();
    });
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_2);
  });
});

describe('full-screen store camera (Addendum A)', () => {
  type Shot = { uri: string; width: number; height: number };

  /** The next takePictureAsync waits for `finish`. */
  function holdShot() {
    const held: { finish?: (photo: Shot) => void } = {};
    cameraControl.takePictureAsync.mockImplementationOnce(() => new Promise<Shot>((resolve) => (held.finish = resolve)));
    return held;
  }

  it('A1: Take storefront photo opens the full-screen camera with a live preview, a round "Take photo" shutter and Close; no inline Capture/Cancel', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    expect(screen.queryByTestId('ci-camera-full')).toBeNull();
    await fireEvent.press(screen.getByTestId('ci-take-photo'));
    expect(await screen.findByTestId('ci-camera-modal')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-camera-full')).toBeOnTheScreen();
    const camera = await screen.findByTestId('camera');
    expect(camera).toHaveProp('facing', 'back');
    expect(screen.getByText(STORE_CAMERA_HINT)).toBeOnTheScreen();
    expect(STORE_CAMERA_HINT).toBe('Frame the storefront');
    const shutter = screen.getByRole('button', { name: 'Take photo' });
    expect(shutter).toHaveProp('testID', 'ci-shutter');
    expect(screen.getByRole('button', { name: 'Close camera' })).toHaveProp('testID', 'ci-camera-close');
    // The shutter waits for the live preview.
    expect(shutter).toBeDisabled();
    await fireEvent(camera, 'cameraReady');
    expect(screen.getByTestId('ci-shutter')).toBeEnabled();
    // The old inline buttons are gone.
    expect(screen.queryByTestId('ci-capture')).toBeNull();
    expect(screen.queryByText('Capture photo')).toBeNull();
    expect(screen.queryByText('Cancel')).toBeNull();
  });

  it('A2: the shutter takes one photo; it is disabled and busy while the photo is being taken, so a double tap takes one picture', async () => {
    const held = holdShot();
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    const shutter = screen.getByTestId('ci-shutter');
    await fireEvent.press(shutter);
    await fireEvent.press(shutter);
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ci-shutter')).toBeDisabled();
    expect(screen.getByTestId('ci-shutter')).toBeBusy();
    expect(screen.getByTestId('ci-camera-close')).toBeDisabled();
    await act(async () => held.finish?.({ uri: PHOTO_1, width: 1200, height: 1600 }));
    expect(await screen.findByTestId('ci-photo-review')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
  });

  it('A3: the review shows the shot; Retake deletes it and returns to the live camera; Use photo closes the camera and the panel shows the thumbnail', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await shoot();
    expect(screen.getByTestId('ci-review-photo')).toHaveProp('source', [{ uri: PHOTO_1 }]);
    // The live preview is not running behind the review.
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retake' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Use photo' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ci-review-retake'));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(screen.queryByTestId('ci-photo-review')).toBeNull();
    expect(screen.getByTestId('ci-camera-full')).toBeOnTheScreen();
    // A fresh live preview: the shutter waits for it again.
    expect(screen.getByTestId('ci-shutter')).toBeDisabled();
    await fireEvent(await screen.findByTestId('camera'), 'cameraReady');
    await shoot();
    expect(screen.getByTestId('ci-review-photo')).toHaveProp('source', [{ uri: PHOTO_2 }]);
    await fireEvent.press(screen.getByTestId('ci-use-photo'));
    expect(screen.queryByTestId('ci-camera-modal')).toBeNull();
    expect(screen.getByTestId('ci-store-photo')).toHaveProp('source', [{ uri: PHOTO_2 }]);
    expect(deletePhoto).toHaveBeenCalledTimes(1);
    expect(deletePhoto).not.toHaveBeenCalledWith(PHOTO_2);
    expect(screen.getByTestId('ci-scan-another')).toBeEnabled();
  });

  it('A4: Close from the live camera returns with no photo and nothing deleted', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-camera-close'));
    expect(screen.queryByTestId('ci-camera-modal')).toBeNull();
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.queryByTestId('ci-store-photo')).toBeNull();
    expect(screen.getByTestId('ci-take-photo')).toBeOnTheScreen();
    expect(screen.getByTestId('ci-vendor-panel')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).not.toHaveBeenCalled();
    expect(deletePhoto).not.toHaveBeenCalled();
  });

  it('A4: Close from the review deletes the unused shot and returns with no photo', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await shoot();
    await fireEvent.press(screen.getByTestId('ci-camera-close'));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(screen.queryByTestId('ci-camera-modal')).toBeNull();
    expect(screen.queryByTestId('ci-store-photo')).toBeNull();
    expect(screen.getByTestId('ci-take-photo')).toBeOnTheScreen();
  });

  it('A4: Android back from the review deletes the unused shot and leaves the screen as before (Save still waits for a photo)', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await emit({ ...PIN, accuracy: 10 });
    await openCamera();
    await shoot();
    await act(async () => screen.getByTestId('ci-camera-modal').props.onRequestClose());
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(screen.queryByTestId('ci-camera-modal')).toBeNull();
    expect(screen.queryByTestId('ci-store-photo')).toBeNull();
    // Same state as before: still waiting for a photo, and a new one can be taken.
    expect(screen.getByTestId('ci-save')).toBeDisabled();
    await takePhoto();
    expect(screen.getByTestId('ci-store-photo')).toHaveProp('source', [{ uri: PHOTO_2 }]);
    expect(screen.getByTestId('ci-save')).toBeEnabled();
  });

  it('A4: Android back is ignored while the photo is being taken; the photo then goes to the review', async () => {
    const held = holdShot();
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-shutter'));
    await act(async () => screen.getByTestId('ci-camera-modal').props.onRequestClose());
    expect(screen.getByTestId('ci-camera-full')).toBeOnTheScreen();
    await act(async () => held.finish?.({ uri: PHOTO_1, width: 1200, height: 1600 }));
    expect(await screen.findByTestId('ci-photo-review')).toBeOnTheScreen();
    expect(deletePhoto).not.toHaveBeenCalled();
  });

  it('A4: a shot under review is deleted by Scan another vendor and on unmount', async () => {
    const r = await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await shoot();
    await fireEvent.press(screen.getByTestId('ci-scan-another'));
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_1);
    expect(screen.queryByTestId('ci-camera-modal')).toBeNull();
    await scanVendor(fakeQr(FAKE_VENDORS[1].id));
    await openCamera();
    await shoot();
    await act(async () => {
      await r.unmount();
    });
    expect(deletePhoto).toHaveBeenCalledWith(PHOTO_2);
  });

  it('A5: one camera at a time: no QR viewfinder while a vendor is shown or the store camera is open, and none during review', async () => {
    await openCi();
    expect(screen.getByTestId('viewfinder')).toBeOnTheScreen();
    await scanVendor(fakeQr(VALID.id));
    expect(screen.queryByTestId('viewfinder')).toBeNull();
    expect(screen.queryByTestId('camera')).toBeNull();
    await openCamera();
    expect(screen.queryByTestId('viewfinder')).toBeNull();
    expect(screen.getAllByTestId('camera')).toHaveLength(1);
    await shoot();
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByTestId('ci-use-photo'));
    expect(screen.queryByTestId('camera')).toBeNull();
    // Scan another vendor brings back the QR viewfinder alone.
    await fireEvent.press(screen.getByTestId('ci-scan-another'));
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(screen.getAllByTestId('camera')).toHaveLength(1);
    expect(screen.queryByTestId('ci-camera-full')).toBeNull();
  });

  it('A5: leaving the tab hides the store camera and stops its preview; coming back shows it again', async () => {
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('tab-account'));
    await waitFor(() => expect(screen.queryByTestId('ci-camera-modal')).toBeNull());
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-ci-location'));
    expect(await screen.findByTestId('ci-camera-full')).toBeOnTheScreen();
    expect(screen.getAllByTestId('camera')).toHaveLength(1);
  });

  it('A6: a failed picture shows STORE_PHOTO_FAILED; the shutter works again and the next picture goes to the review', async () => {
    cameraControl.takePictureAsync.mockRejectedValueOnce(new Error('camera busy'));
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-shutter'));
    expect(await screen.findByTestId('ci-camera-error')).toHaveTextContent(STORE_PHOTO_FAILED);
    expect(screen.queryByTestId('ci-photo-review')).toBeNull();
    expect(screen.getByTestId('ci-shutter')).toBeEnabled();
    await shoot();
    expect(screen.queryByTestId('ci-camera-error')).toBeNull();
    expect(screen.getByTestId('ci-review-photo')).toHaveProp('source', [{ uri: PHOTO_1 }]);
  });

  it('A6: after a failure, closing the camera leaves STORE_PHOTO_FAILED in the panel; Take storefront photo tries again', async () => {
    cameraControl.takePictureAsync.mockRejectedValueOnce(new Error('camera busy'));
    await openCi();
    await scanVendor(fakeQr(VALID.id));
    await openCamera();
    await fireEvent.press(screen.getByTestId('ci-shutter'));
    expect(await screen.findByTestId('ci-camera-error')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('ci-camera-close'));
    expect(screen.getByTestId('ci-photo-panel')).toHaveTextContent(STORE_PHOTO_FAILED, { exact: false });
    await takePhoto();
    expect(screen.getByTestId('ci-photo-panel')).not.toHaveTextContent(STORE_PHOTO_FAILED, { exact: false });
    expect(screen.getByTestId('ci-store-photo')).toHaveProp('source', [{ uri: PHOTO_1 }]);
  });
});
