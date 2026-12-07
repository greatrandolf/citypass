/**
 * sweeper-mobile-check-in AC-18..AC-27, AC-29, AC-30, AC-34: the check-in screen on the real routes
 * with fake camera, location, crypto, outbox files and SweeperService. Synthetic data, fixed clock.
 */
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { resetOutboxSession } from '@/hooks/use-check-in-outbox';
import { clearSweeperSession } from '@/hooks/use-sweeper-board';
import { authService, sweeperService } from '@/services';
import { checkInMessages, NOT_SENT_MESSAGE } from '@/utils/check-in-errors';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState } from '../../../../../jest/app-state';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { checkInOutboxFilesModule, outboxFilesControl } from '../../../../../jest/fakes/check-in-outbox-files';
import { fakeUuid } from '../../../../../jest/fakes/crypto';
import { locationControl, locationModule } from '../../../../../jest/fakes/location';
import { FAKE_JPEG_BASE64, TEST_SWEEPER, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { textRecognitionControl, textRecognitionModule } from '../../../../../jest/fakes/text-recognition';
import { centerOf, MON_0410, MON_0412, outsideOf } from '../../../../../jest/fixtures/sweepers';
import { NEED_PHOTO, NEED_RATING, PRIVACY_NOTICE, SAVE_FAILED } from '../CheckInScreen';
import { ACCEPTED_TITLE, DUPLICATE_TEXT } from '../CheckInResult';
import { CHECK_IN_CAMERA_ASK } from '../CheckInCamera';
import { LEAVE_TITLE } from '../LeaveDialog';

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CAMERA_FILE = 'file:///cache/Camera/test-photo.jpg';
const MESSAGES = checkInMessages(1);

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0410 });
  fakeAuth.__reset();
  fakeSweepers.__reset();
  cameraControl.reset();
  textRecognitionControl.reset();
  clearSweeperSession();
  resetOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_SWEEPER);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** Opens the list, then the check-in screen on top of it (so back has somewhere to go). */
async function openCheckIn(routeId = 'r1') {
  const r = await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
  expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
  await act(async () => router.push(`/sweepers/check-in/${routeId}`));
  await screen.findByTestId('check-in-route');
  return r;
}

async function fix(lat: number, lng: number, accuracy: number | null = 12, extra: { mocked?: boolean; timestamp?: number } = {}) {
  await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
  await act(async () => locationControl.emit({ lat, lng, accuracy, ...extra }));
}
const goodFix = () => fix(centerOf(0).lat, centerOf(0).lng, 12);

async function takePhoto() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Take photo' }));
  expect(await screen.findByTestId('photo-preview')).toBeOnTheScreen();
}
const rate = (n: number) => fireEvent.press(screen.getByRole('button', { name: n === 1 ? '1 star' : `${n} stars` }));
const sendButton = () => screen.getByTestId('send-check-in');
const reasons = () => screen.queryByTestId('send-reasons');

async function readyToSend() {
  await openCheckIn();
  await goodFix();
  await takePhoto();
  await rate(4);
}

describe('camera (AC-18)', () => {
  it('asks for the camera when undetermined, and offers settings when denied for good', async () => {
    cameraControl.setPermission({ granted: false, status: 'undetermined', canAskAgain: true });
    await openCheckIn();
    expect(screen.getByText(CHECK_IN_CAMERA_ASK)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Allow camera' })).toBeOnTheScreen();
    await act(async () => cameraControl.setPermission({ granted: false, status: 'denied', canAskAgain: false }));
    expect(await screen.findByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Allow camera' })).toBeNull();
  });

  it('takes one photo without EXIF, previews it, and Retake deletes the camera file', async () => {
    await openCheckIn();
    await takePhoto();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    const options = cameraControl.takePictureAsync.mock.calls[0][0] as Record<string, unknown>;
    expect(options).not.toHaveProperty('exif', true);
    expect(options).not.toHaveProperty('additionalExif');
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Retake' }));
    expect(textRecognitionModule.deletePhoto).toHaveBeenCalledWith(CAMERA_FILE);
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });
});

describe('location permission (AC-19)', () => {
  it('is requested only when the check-in screen mounts', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/sweepers' });
    expect(await screen.findByText('Route 1 · Test Street North')).toBeOnTheScreen();
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
    await act(async () => router.push('/sweepers/check-in/r1'));
    await waitFor(() => expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1));
  });

  it('denied: explains, offers Open settings, and Send is disabled', async () => {
    locationControl.setRequestResult({ status: 'denied', canAskAgain: false });
    await openCheckIn();
    const panel = within(screen.getByTestId('location-panel'));
    expect(await panel.findByText('Location is off for CityPass Verifier. Allow location to check in.')).toBeOnTheScreen();
    expect(panel.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();
    expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
  });

  it('approximate location only: asks for precise location', async () => {
    locationControl.setRequestResult({ android: { accuracy: 'coarse' } });
    await openCheckIn();
    const panel = within(screen.getByTestId('location-panel'));
    expect(await panel.findByText('Turn on precise location for CityPass Verifier.')).toBeOnTheScreen();
    expect(panel.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
  });

  it('location services off', async () => {
    locationControl.setServicesEnabled(false);
    await openCheckIn();
    expect(await within(screen.getByTestId('location-panel')).findByText('Turn on location services to check in.')).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();
  });
});

describe('live fix (AC-20)', () => {
  it('shows the accuracy of each fix and blocks Send with a visible reason until the fix is usable', async () => {
    await openCheckIn();
    await takePhoto();
    await rate(4);
    await fix(centerOf(0).lat, centerOf(0).lng, 51);
    expect(screen.getByTestId('location-accuracy')).toHaveTextContent('Accuracy ± 51 m');
    expect(within(reasons()!).getByText('• Waiting for a GPS accuracy of 50 m or better')).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();

    await fix(centerOf(0).lat, centerOf(0).lng, 8, { mocked: true });
    expect(within(reasons()!).getByText('• Turn off mock-location apps to check in.')).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();

    await fix(centerOf(0).lat, centerOf(0).lng, 12);
    expect(screen.getByTestId('location-accuracy')).toHaveTextContent('Accuracy ± 12 m');
    expect(screen.getByTestId('location-advice')).toHaveTextContent('Inside the route area');
    expect(reasons()).toBeNull();
    expect(sendButton()).toBeEnabled();

    // 31 s with no new fix: stale.
    await act(async () => jest.advanceTimersByTime(31_000));
    expect(within(reasons()!).getByText('• Waiting for a new GPS fix')).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();
  });

  it('outside the polygon is advice only and never disables Send', async () => {
    await openCheckIn();
    await takePhoto();
    await rate(4);
    await fix(outsideOf(0).lat, outsideOf(0).lng, 12);
    expect(screen.getByTestId('location-advice')).toHaveTextContent('Outside the route area');
    expect(sendButton()).toBeEnabled();
  });
});

describe('rating (AC-21)', () => {
  it('has five named star buttons of at least 44×44 with a selected state; Send waits for a rating', async () => {
    await openCheckIn();
    await goodFix();
    await takePhoto();
    const group = within(screen.getByTestId('star-rating'));
    expect(screen.getByLabelText('Work rating')).toBeOnTheScreen();
    const stars = ['1 star', '2 stars', '3 stars', '4 stars', '5 stars'].map((name) => group.getByRole('button', { name }));
    for (const star of stars) {
      const style = StyleSheet.flatten(star.props.style) as { minWidth?: number; minHeight?: number; width?: number; height?: number };
      expect(style.minWidth ?? style.width).toBeGreaterThanOrEqual(44);
      expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(44);
    }
    expect(within(reasons()!).getByText(`• ${NEED_RATING}`)).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();

    await rate(4);
    await rate(2);
    expect(group.getByRole('button', { name: '2 stars', selected: true })).toBeOnTheScreen();
    expect(group.getByRole('button', { name: '4 stars', selected: false })).toBeOnTheScreen();
    expect(sendButton()).toBeEnabled();
  });

  it('with nothing done, every reason is listed as visible text (AC-34)', async () => {
    await openCheckIn();
    const list = within(reasons()!);
    expect(list.getByText(`• ${NEED_PHOTO}`)).toBeOnTheScreen();
    expect(list.getByText(`• ${NEED_RATING}`)).toBeOnTheScreen();
    expect(sendButton()).toBeDisabled();
  });
});

describe('request and accepted (AC-22, AC-23)', () => {
  it('sends one check-in with the capture ID, newest fix, prepared JPEG and rating; shows the receipt; Done shows the new status', async () => {
    jest.setSystemTime(MON_0412);
    await readyToSend();
    const hold = fakeSweepers.__holdSubmit();
    await fireEvent.press(sendButton());
    await waitFor(() => expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1));
    expect(screen.getByText('Sending…')).toBeOnTheScreen();
    await fireEvent.press(sendButton());
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(1);

    const req = fakeSweepers.__calls.submitCheckIn[0];
    expect(req.clientRequestId).toMatch(UUID_V4);
    expect(req.clientRequestId).toBe(fakeUuid(1));
    expect(req).toMatchObject({
      routeId: 'r1',
      location: { lat: centerOf(0).lat, lng: centerOf(0).lng, accuracyM: 12 },
      photoBase64: FAKE_JPEG_BASE64,
      rating: 4,
    });
    expect(Number.isNaN(Date.parse(req.capturedAt))).toBe(false);
    // The camera file is deleted right after the resize (AC-30).
    expect(fakeSweepers.__calls.prepareJpeg).toEqual([CAMERA_FILE]);
    expect(textRecognitionModule.deletePhoto).toHaveBeenCalledWith(CAMERA_FILE);

    await act(async () => hold.release());
    const banner = await screen.findByTestId('check-in-accepted');
    expect(within(banner).getByText(ACCEPTED_TITLE)).toBeOnTheScreen();
    expect(within(banner).getByText('Route 1 · Test Street North')).toBeOnTheScreen();
    expect(within(banner).getByText('Received at 4:12 AM')).toBeOnTheScreen();
    expect(within(banner).getByText('Shift: Mon 7 Dec 2026 · 4:00–8:00 AM')).toBeOnTheScreen();
    expect(within(banner).getByText('Rated 4 of 5')).toBeOnTheScreen();
    expect(within(banner).queryByText(DUPLICATE_TEXT)).toBeNull();
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
    expect(outboxFilesControl.removed).toEqual(expect.arrayContaining([`${fakeUuid(1)}.json`, `${fakeUuid(1)}.jpg`]));

    await fireEvent.press(within(banner).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Checked in 4:12 AM')).toBeOnTheScreen();
  });

  it('a duplicate response says it was already received', async () => {
    await readyToSend();
    // The server had stored this ID already (e.g. the first reply was lost): it returns the stored result.
    const real = fakeSweepers.submitCheckIn.bind(fakeSweepers);
    jest.spyOn(fakeSweepers, 'submitCheckIn').mockImplementationOnce(async (req) => ({ ...(await real(req)), duplicate: true }));
    await fireEvent.press(sendButton());
    const banner = await screen.findByTestId('check-in-accepted');
    expect(within(banner).getByText(ACCEPTED_TITLE)).toBeOnTheScreen();
    expect(within(banner).getByText(DUPLICATE_TEXT)).toBeOnTheScreen();
    expect(within(banner).getByText('Rated 4 of 5')).toBeOnTheScreen();
  });
});

describe('rejections (AC-24, AC-25)', () => {
  it.each(['outside-route', 'low-accuracy'] as const)('%s: Update location and retry resends the same ID, photo and rating with the newest fix', async (reason) => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome(reason);
    await fireEvent.press(sendButton());
    const banner = await screen.findByTestId('check-in-fixable');
    expect(within(banner).getByText(MESSAGES[reason])).toBeOnTheScreen();
    expect(screen.queryByText(ACCEPTED_TITLE)).toBeNull();
    expect(outboxFilesControl.names()).toEqual([`${fakeUuid(1)}.jpg`, `${fakeUuid(1)}.json`]);

    const next = { lat: centerOf(0).lat + 0.0001, lng: centerOf(0).lng, accuracy: 6 };
    await fix(next.lat, next.lng, next.accuracy);
    await fireEvent.press(screen.getByRole('button', { name: 'Update location and retry' }));
    await screen.findByTestId('check-in-accepted');
    const [first, second] = fakeSweepers.__calls.submitCheckIn;
    expect(second.clientRequestId).toBe(first.clientRequestId);
    expect(second.photoBase64).toBe(first.photoBase64);
    expect(second.rating).toBe(4);
    expect(second.location).toEqual({ lat: next.lat, lng: next.lng, accuracyM: 6 });
  });

  it.each(['no-active-shift', 'photo-invalid', 'route-not-found', 'not-owner', 'not-authorized', 'invalid-request'] as const)(
    '%s: shows the message and Done, and deletes the outbox item',
    async (reason) => {
      await readyToSend();
      fakeSweepers.__setSubmitOutcome(reason);
      await fireEvent.press(sendButton());
      const banner = await screen.findByTestId('check-in-final');
      expect(within(banner).getByText(MESSAGES[reason])).toBeOnTheScreen();
      expect(within(banner).getByRole('button', { name: 'Done' })).toBeOnTheScreen();
      await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
      expect(screen.queryByText(ACCEPTED_TITLE)).toBeNull();
    },
  );

  it('an account that may not send check-ins is told so and stays signed in (AC-25)', async () => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome('not-authorized');
    await fireEvent.press(sendButton());
    expect(await screen.findByText('Your account cannot send check-ins. Sign in again or ask your administrator.')).toBeOnTheScreen();
    expect(screen.getByTestId('check-in-screen')).toBeOnTheScreen();
    expect(fakeAuth.__persisted()?.user.id).toBe(TEST_SWEEPER.id);
  });

  it('Retake photo after a rejection starts a new check-in with a new ID', async () => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome('photo-invalid');
    await fireEvent.press(sendButton());
    await screen.findByTestId('check-in-final');
    await fireEvent.press(screen.getByRole('button', { name: 'Retake photo' }));
    await takePhoto();
    await rate(3);
    await goodFix();
    await fireEvent.press(sendButton());
    await screen.findByTestId('check-in-accepted');
    const ids = fakeSweepers.__calls.submitCheckIn.map((c) => c.clientRequestId);
    expect(ids).toEqual([fakeUuid(1), fakeUuid(2)]);
  });

  it('a photo that cannot be prepared deletes the camera file and asks for a retake', async () => {
    await openCheckIn();
    await goodFix();
    await takePhoto();
    await rate(4);
    fakeSweepers.__setPrepareFailure(new Error('resize failed'));
    await fireEvent.press(sendButton());
    expect(await screen.findByText('The photo could not be prepared. Retake it.')).toBeOnTheScreen();
    expect(textRecognitionModule.deletePhoto).toHaveBeenCalledWith(CAMERA_FILE);
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
    expect(outboxFilesControl.names()).toEqual([]);
  });

  it('a full disk is reported and nothing is sent', async () => {
    await readyToSend();
    outboxFilesControl.failNextWrite = true;
    await fireEvent.press(sendButton());
    expect(await screen.findByTestId('check-in-local-error')).toBeOnTheScreen();
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
  });

  it('a send that fails after saving (the kept photo cannot be read) is reported, not dropped silently', async () => {
    await readyToSend();
    jest.spyOn(checkInOutboxFilesModule.checkInOutboxFiles, 'readPhoto').mockRejectedValueOnce(new Error('read failed'));
    await fireEvent.press(sendButton());
    expect(await screen.findByTestId('check-in-local-error')).toHaveTextContent(SAVE_FAILED);
    expect(fakeSweepers.__calls.submitCheckIn).toHaveLength(0);
    expect(outboxFilesControl.names()).toEqual([`${fakeUuid(1)}.jpg`, `${fakeUuid(1)}.json`]);
  });
});

describe('no silent loss (AC-26)', () => {
  it('a network failure keeps the capture on the phone; Retry resends the same ID and removes it on success', async () => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome(new Error('unavailable'));
    await fireEvent.press(sendButton());
    const banner = await screen.findByTestId('check-in-retry');
    expect(within(banner).getByText(NOT_SENT_MESSAGE)).toBeOnTheScreen();
    const id = fakeUuid(1);
    expect(outboxFilesControl.names()).toEqual([`${id}.jpg`, `${id}.json`]);
    expect(outboxFilesControl.meta(id)).toMatchObject({ ownerUid: TEST_SWEEPER.id, rating: 4, lastOutcome: 'retry' });

    await fireEvent.press(within(banner).getByRole('button', { name: 'Retry' }));
    await screen.findByTestId('check-in-accepted');
    expect(fakeSweepers.__calls.submitCheckIn.map((c) => c.clientRequestId)).toEqual([id, id]);
    await waitFor(() => expect(outboxFilesControl.names()).toEqual([]));
  });
});

describe('leaving (AC-29)', () => {
  it('with nothing captured, back leaves at once', async () => {
    const r = await openCheckIn();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(r.getPathname()).toBe('/sweepers'));
    expect(screen.queryByText(LEAVE_TITLE)).toBeNull();
  });

  it('Keep and leave saves the capture as not sent yet', async () => {
    fakeSweepers.__setSubmitOutcome('network', 'network');
    await readyToSend();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    const dialog = within(await screen.findByTestId('leave-dialog'));
    expect(dialog.getByText(LEAVE_TITLE)).toBeOnTheScreen();
    await fireEvent.press(dialog.getByRole('button', { name: 'Keep and leave' }));
    await waitFor(() => expect(screen.queryByTestId('check-in-screen')).toBeNull());
    expect(outboxFilesControl.names()).toEqual([`${fakeUuid(1)}.jpg`, `${fakeUuid(1)}.json`]);
    expect(await screen.findByText('1 check-in not sent yet')).toBeOnTheScreen();
  });

  it('Discard deletes the item and its files', async () => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome('network');
    await fireEvent.press(sendButton());
    await screen.findByTestId('check-in-retry');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(within(await screen.findByTestId('leave-dialog')).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByTestId('check-in-screen')).toBeNull());
    expect(outboxFilesControl.names()).toEqual([]);
    expect(outboxFilesControl.removed).toEqual([`${fakeUuid(1)}.json`, `${fakeUuid(1)}.jpg`]);
  });

  it('Discard of a photo never saved deletes the camera file', async () => {
    await openCheckIn();
    await takePhoto();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    const dialog = within(await screen.findByTestId('leave-dialog'));
    expect(dialog.queryByRole('button', { name: 'Keep and leave' })).toBeNull();
    await fireEvent.press(dialog.getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByTestId('check-in-screen')).toBeNull());
    expect(textRecognitionModule.deletePhoto).toHaveBeenCalledWith(CAMERA_FILE);
  });
});

describe('privacy and short-lived data (AC-30)', () => {
  it('shows the privacy notice', async () => {
    await openCheckIn();
    expect(within(screen.getByTestId('privacy-notice')).getByText(PRIVACY_NOTICE)).toBeOnTheScreen();
  });

  it('removes the location subscription on blur and on unmount', async () => {
    await openCheckIn();
    await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
    await act(async () => router.push('/sweepers/account'));
    await waitFor(() => expect(locationControl.activeWatches()).toBe(0));
    expect(locationControl.removedWatches()).toBe(1);

    await act(async () => router.back());
    await waitFor(() => expect(locationControl.activeWatches()).toBe(1));
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByTestId('check-in-screen')).toBeNull());
    expect(locationControl.activeWatches()).toBe(0);
    expect(locationControl.removedWatches()).toBe(2);
  });
});

describe('accessibility (AC-34)', () => {
  it('outcome banners are announced', async () => {
    await readyToSend();
    fakeSweepers.__setSubmitOutcome('no-active-shift');
    await fireEvent.press(sendButton());
    const banner = await screen.findByTestId('check-in-final');
    expect(within(banner).getByRole('alert')).toBeOnTheScreen();
  });
});
