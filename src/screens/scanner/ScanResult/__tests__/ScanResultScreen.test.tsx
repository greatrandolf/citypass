import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { Colors } from '@/constants/theme';
import { authService, reportPhotos, ScanError, scanService } from '@/services';
import { daysSinceExpiry, formatTime } from '@/utils/dates';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { locationControl } from '../../../../../jest/fakes/location';
import { keptPhotoUri, reportPhotoFilesControl } from '../../../../../jest/fakes/report-photo-files';
import { enterPrintedId, scanCard, scanQr } from '../../../../../jest/scan-flow';
import {
  fakeQr,
  FAKE_VENDORS,
  TAMPERED_QR,
  TEST_INSPECTOR,
  UNREGISTERED_QR,
  type FakeAuthService,
  type FakeScanService,
} from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const [VALID, EXPIRED, REVOKED, MISMATCH] = FAKE_VENDORS;

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});
afterEach(() => jest.restoreAllMocks());

/** Scans `token`; a CityPass-shaped one gets `printedId` (default: the ID in its payload). */
async function scanned(token: string, printedId?: string) {
  const r = await renderRouter(appRoutes(), { initialUrl: '/' });
  await scanCard(token, printedId);
  await waitFor(() => expect(r.getPathname()).toMatch(/^\/result\//));
  return r;
}

describe('result screen (AC7)', () => {
  it('valid QR: banner, scanner-safe vendor card, MATCHED', async () => {
    await scanned(fakeQr(VALID.id));
    expect(screen.getByText('Verification Result')).toBeOnTheScreen();
    expect(screen.getByText('Cebu CityPass Registry')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Back to Scanner' })).toBeOnTheScreen();
    const banner = screen.getByRole('alert');
    expect(banner).toHaveAccessibleName('Valid & Registered ID. Printed ID matches official Cebu City QR record.');
    expect(banner).toHaveStyle({ backgroundColor: Colors.light.successContainer, borderColor: Colors.light.success });
    const card = within(screen.getByTestId('vendor-card'));
    expect(card.getByText(VALID.id)).toBeOnTheScreen();
    expect(card.getByText(VALID.fullName)).toBeOnTheScreen();
    expect(card.getByText('Active Pass')).toBeOnTheScreen();
    expect(card.getByText('Association')).toBeOnTheScreen();
    expect(card.getByText(VALID.associationName)).toBeOnTheScreen();
    expect(card.getByText('Business type')).toBeOnTheScreen();
    expect(card.getByText('Dry goods')).toBeOnTheScreen();
    expect(card.getByText('Valid Until')).toBeOnTheScreen();
    expect(card.getByText('Dec 31, 2099')).toHaveStyle({ color: Colors.light.success });
    expect(card.getByText('QR Checksum')).toBeOnTheScreen();
    expect(card.getByText('MATCHED')).toBeOnTheScreen();
    expect(screen.getByText(/^Checked at \d{1,2}:\d{2} (AM|PM)$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log Verified Inspection' })).toBeOnTheScreen();
  });

  it('the photo loads for the face check, with initials until it does and on failure', async () => {
    await scanned(fakeQr(VALID.id));
    expect(screen.getByLabelText(`${VALID.fullName} (no photo)`)).toBeOnTheScreen();
    const image = await screen.findByTestId('vendor-photo-image');
    // expo-image normalizes `source` to an array.
    expect(image).toHaveProp('source', [{ uri: `https://example.test/${VALID.photoPath}` }]);
    expect(screen.getByTestId('vendor-photo')).toHaveStyle({ borderColor: Colors.light.success, width: 80, height: 80 });
    await fireEvent(image, 'load', { nativeEvent: { cacheType: 'none', source: { url: '', width: 80, height: 80, mediaType: null } } });
    expect(screen.queryByLabelText(`${VALID.fullName} (no photo)`)).toBeNull();
  });

  it('a photo that fails to load falls back to initials', async () => {
    await scanned(fakeQr(VALID.id));
    await fireEvent(await screen.findByTestId('vendor-photo-image'), 'error', { nativeEvent: { error: 'HTTP 403' } });
    expect(screen.queryByTestId('vendor-photo-image')).toBeNull();
    expect(screen.getByText('AT')).toBeOnTheScreen();
  });

  it('expired: lapsed N days ago, Expired On in the warning colour, Flag for Renewal', async () => {
    await scanned(fakeQr(EXPIRED.id));
    const days = daysSinceExpiry(EXPIRED.expiryDate, new Date());
    expect(screen.getByText('Accreditation Expired')).toBeOnTheScreen();
    expect(screen.getByText(`ID matches registry, but validity lapsed ${days} days ago.`)).toBeOnTheScreen();
    expect(screen.getByText('Expired On')).toBeOnTheScreen();
    expect(screen.getByText('Jan 31, 2020')).toHaveStyle({ color: Colors.light.warning });
    expect(within(screen.getByTestId('vendor-card')).getByText('Expired')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Flag for Renewal' })).toBeOnTheScreen();
  });

  it('not-registered QR: Unverified QR Payload with the ID, Report Unregistered ID', async () => {
    await scanned(UNREGISTERED_QR);
    expect(screen.getByText('Unregistered / Not Found')).toBeOnTheScreen();
    expect(screen.getByText('No Cebu City Hall record matches this QR code.')).toBeOnTheScreen();
    const card = within(screen.getByTestId('unverified-card'));
    expect(card.getByText('Unverified QR Payload')).toBeOnTheScreen();
    expect(card.queryByText('Unverified Vendor ID')).toBeNull();
    expect(card.getByText('ID: CEB-VND-2026-9999')).toBeOnTheScreen();
    expect(
      card.getByText('This printed ID may be counterfeit, altered, or not yet registered in the Cebu City Market records.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('vendor-card')).toBeNull();
    expect(screen.getByRole('button', { name: 'Report Unregistered ID' })).toBeOnTheScreen();
  });

  it('tampered: Fake ID, ID not genuine, Report Invalid ID', async () => {
    await scanned(TAMPERED_QR);
    expect(screen.getByText('Fake ID')).toBeOnTheScreen();
    expect(screen.getByText('This QR code was not issued by Cebu CityPass or has been altered.')).toBeOnTheScreen();
    expect(screen.getByText('ID: not genuine')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Report Invalid ID' })).toBeOnTheScreen();
  });

  it('mismatch: its own text, Mismatch pill and MISMATCH checksum', async () => {
    await scanned(fakeQr(MISMATCH.id));
    expect(screen.getByText('QR Does Not Match Record')).toBeOnTheScreen();
    expect(
      screen.getByText('This vendor is registered, but the QR is outdated or altered. A newer ID may have been issued.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Mismatch')).toBeOnTheScreen();
    expect(screen.getByText('MISMATCH')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Report Invalid ID' })).toBeOnTheScreen();
  });

  it('revoked: Pass Revoked, Revoked pill, error colours', async () => {
    await scanned(fakeQr(REVOKED.id));
    expect(screen.getByText('Pass Revoked')).toBeOnTheScreen();
    expect(screen.getByText("This vendor's pass has been revoked by the City Market office.")).toBeOnTheScreen();
    expect(screen.getByText('Revoked')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveStyle({ backgroundColor: Colors.light.errorContainer });
    expect(screen.getByRole('button', { name: 'Report Invalid ID' })).toBeOnTheScreen();
  });

  it('an unknown scanId (e.g. after a web reload) says the result is gone', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/result/scan-404' });
    expect(await screen.findByText('This result is no longer available.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
  });

  it('the back button returns to the Scanner', async () => {
    const r = await scanned(fakeQr(VALID.id));
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Scanner' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
  });
});

describe('actions (AC8)', () => {
  it('Log Verified Inspection records once, then shows the done state', async () => {
    await scanned(fakeQr(VALID.id));
    const hold = fakeScans.__hold();
    await fireEvent.press(screen.getByRole('button', { name: 'Log Verified Inspection' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeBusy();
    await act(async () => hold.release());
    const done = await screen.findByTestId('action-done');
    expect(done).toBeDisabled();
    expect(done).toHaveAccessibleName(/^Inspection logged · \d{1,2}:\d{2} (AM|PM)$/);
    await fireEvent.press(done);
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'inspected']]);
  });

  it.each([
    [fakeQr(EXPIRED.id), 'Flag for Renewal', 'renewal-flagged', 'Flagged for renewal'],
    [UNREGISTERED_QR, 'Report Unregistered ID', 'reported', 'Reported'],
    [TAMPERED_QR, 'Report Invalid ID', 'reported', 'Reported'],
  ])('%s: "%s" records %s', async (token, label, action, doneLabel) => {
    await scanned(token);
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(new RegExp(`^${doneLabel} · `));
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', action]]);
  });

  it('a refused action shows the error inline and keeps the button', async () => {
    await scanned(fakeQr(VALID.id));
    fakeScans.__failNext(new ScanError('already-recorded'));
    await fireEvent.press(screen.getByRole('button', { name: 'Log Verified Inspection' }));
    expect(await screen.findByText('Already recorded.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log Verified Inspection' })).toBeOnTheScreen();
  });

  it('the done state survives leaving and reopening the result', async () => {
    const r = await scanned(fakeQr(VALID.id));
    await fireEvent.press(screen.getByRole('button', { name: 'Log Verified Inspection' }));
    await screen.findByTestId('action-done');
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    await fireEvent.press(screen.getByTestId('tab-results'));
    await fireEvent.press(await screen.findByTestId('history-scan-1'));
    expect(await screen.findByTestId('action-done')).toBeDisabled();
  });

  it('Scan Next ID returns to the Scanner tab', async () => {
    const r = await scanned(fakeQr(VALID.id));
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
  });

  it('the done time is the server time of the action', () => {
    expect(formatTime('2026-11-25T03:05:00Z')).toMatch(/^\d{1,2}:05 (AM|PM)$/);
  });
});

describe('printed-id-match results', () => {
  const PRINTED = 'CEB-VND-2026-0135';

  it('tampered (not a CityPass code): red Fake ID banner and the Fake Details card', async () => {
    await scanned(TAMPERED_QR);
    const banner = screen.getByRole('alert');
    expect(banner).toHaveAccessibleName('Fake ID. This QR code was not issued by Cebu CityPass or has been altered.');
    expect(banner).toHaveStyle({ backgroundColor: Colors.light.errorContainer, borderColor: Colors.light.error });
    const card = within(screen.getByTestId('unverified-card'));
    expect(card.getByText('Fake Details')).toBeOnTheScreen();
    expect(card.getByText('This QR code is not a valid CityPass code.')).toBeOnTheScreen();
    expect(card.queryByText('Unverified QR Payload')).toBeNull();
  });

  it('id-mismatch: red Fake ID Card banner, the typed printed ID and the QR owner row', async () => {
    await scanned(fakeQr(VALID.id), PRINTED.toLowerCase());
    const banner = screen.getByRole('alert');
    expect(banner).toHaveAccessibleName('Fake ID Card. The printed Vendor ID does not match this QR code.');
    expect(banner).toHaveStyle({ backgroundColor: Colors.light.errorContainer, borderColor: Colors.light.error });
    const card = within(screen.getByTestId('mismatch-card'));
    expect(card.getByText('Printed Vendor ID')).toBeOnTheScreen();
    expect(card.getByTestId('mismatch-printed-id')).toHaveTextContent(PRINTED);
    expect(card.getByText('This QR code belongs to')).toBeOnTheScreen();
    const owner = card.getByRole('button', { name: `View account of ${VALID.fullName}` });
    expect(within(owner).getByText(VALID.fullName)).toBeOnTheScreen();
    expect(within(owner).getByText(VALID.id)).toBeOnTheScreen();
    expect(within(owner).getByLabelText(`${VALID.fullName} (no photo)`)).toBeOnTheScreen();
    expect(screen.queryByTestId('vendor-card')).toBeNull();
    expect(screen.getByRole('button', { name: 'Report Fake ID' })).toBeOnTheScreen();
  });

  it('id-mismatch: Report records reported', async () => {
    await scanned(fakeQr(VALID.id), PRINTED);
    await fireEvent.press(screen.getByRole('button', { name: 'Report Fake ID' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · /);
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
  });

  it('a differing printed ID on an unregistered QR is the Not Found result with the printed ID', async () => {
    await scanned(UNREGISTERED_QR, PRINTED);
    expect(screen.getByText('Unregistered / Not Found')).toBeOnTheScreen();
    expect(within(screen.getByTestId('unverified-card')).getByText(`ID: ${PRINTED}`)).toBeOnTheScreen();
  });

  it.each([
    [VALID.id, 'Valid & Registered ID'],
    [EXPIRED.id, 'Accreditation Expired'],
    [REVOKED.id, 'Pass Revoked'],
    [MISMATCH.id, 'QR Does Not Match Record'],
  ])('a matching printed ID in any case (%s) gives "%s"', async (id, title) => {
    await scanned(fakeQr(id), id.toLowerCase());
    expect(screen.getByText(title)).toBeOnTheScreen();
  });

  it('the owner row opens the Vendor profile; back returns to the result', async () => {
    const r = await scanned(fakeQr(VALID.id), PRINTED);
    await fireEvent.press(screen.getByRole('button', { name: `View account of ${VALID.fullName}` }));
    await waitFor(() => expect(r.getPathname()).toBe('/vendor/scan-1'));
    expect(await screen.findByTestId('vendor-profile')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Result' }));
    await waitFor(() => expect(r.getPathname()).toBe('/result/scan-1'));
    expect(screen.getByText('Fake ID Card')).toBeOnTheScreen();
  });

  it('history labels: id-mismatch shows Fake ID Card, tampered shows Fake ID', async () => {
    const r = await scanned(fakeQr(VALID.id), PRINTED);
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    await scanCard(TAMPERED_QR);
    await waitFor(() => expect(r.getPathname()).toBe('/result/scan-2'));
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await fireEvent.press(await screen.findByTestId('tab-results'));
    expect(within(await screen.findByTestId('history-scan-1')).getByText('Fake ID Card')).toBeOnTheScreen();
    expect(within(screen.getByTestId('history-scan-2')).getByText('Fake ID')).toBeOnTheScreen();
  });
});

/**
 * scan-report-photo AC8–AC11 (Amendment A1): the result screen with a kept photo. A non-CityPass
 * QR takes one photo in parallel (the Jest camera's synthetic URI), so a tampered result has one.
 */
describe('report with the captured photo (scan-report-photo)', () => {
  const KEPT = keptPhotoUri('scan-1');
  const VIEW = { name: 'View captured photo of the ID card' };
  // inspector-reports-log step 13: the privacy helper now names the note and the location too.
  const HELPER = 'The photo, your note and your location are sent to Cebu City for investigation.';

  beforeEach(() => cameraControl.reset());

  /** A tampered result whose parallel photo has been attached. */
  async function tamperedWithPhoto() {
    const r = await scanned(TAMPERED_QR);
    expect(await screen.findByRole('button', VIEW)).toBeOnTheScreen();
    return r;
  }

  it('AC8: View captured photo, Report and the helper line are shown; valid / expired / no photo show no View button', async () => {
    await tamperedWithPhoto();
    expect(screen.getByRole('button', { name: 'Report Invalid ID' })).toBeOnTheScreen();
    expect(screen.getByText(HELPER)).toBeOnTheScreen();
    expect(screen.getByTestId('view-photo')).toHaveStyle({ minHeight: 44 });
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });

  it.each([
    ['valid', () => fakeQr(VALID.id)],
    ['expired', () => fakeQr(EXPIRED.id)],
    ['not-registered with no photo (typed check)', () => UNREGISTERED_QR],
  ])('AC8: %s has no View button and no helper line', async (_, token) => {
    await scanned(token());
    expect(screen.queryByRole('button', VIEW)).toBeNull();
    expect(screen.queryByText(HELPER)).toBeNull();
  });

  it('AC9: without a photo Report sends no photo, as before', async () => {
    await scanned(UNREGISTERED_QR);
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM)$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([undefined]);
  });

  it('AC9: Report sends the photo in the report call; busy state; done "with photo"; the local file is deleted', async () => {
    await tamperedWithPhoto();
    const hold = fakeScans.__hold();
    // __hold gates verifyQr only through begin(); recordAction also awaits it.
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(screen.getByRole('button', { name: 'Sending report with photo…' })).toBeBusy();
    expect(screen.getByTestId('photo-helper')).toHaveTextContent('Sending report with photo…');
    expect(screen.getByTestId('photo-helper')).toHaveProp('accessibilityLiveRegion', 'polite');
    await act(async () => hold.release());
    const done = await screen.findByTestId('action-done');
    expect(done).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM) · with photo$/);
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: KEPT }]);
    expect(reportPhotoFilesControl.removed).toContain(KEPT);
    expect(screen.queryByRole('button', VIEW)).toBeNull();
    // A second report is impossible: the done state is disabled.
    expect(done).toBeDisabled();
  });

  // inspector-reports-log AC21 supersedes "Retry report" here: a connection failure keeps the
  // report (with its prepared photo) as "Not sent yet", sent again from "Send now".
  it('AC10: an upload failure keeps the report as "Not sent yet"; nothing recorded; Send now sends the kept photo', async () => {
    await tamperedWithPhoto();
    fakeScans.__failNext(new ScanError('upload'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByTestId('report-not-sent')).toHaveTextContent('Not sent yet. It will be sent when you are back online.');
    expect(screen.queryByTestId('action-done')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report Invalid ID' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report without photo' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Send now' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/ · with photo$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: KEPT }, { photoBase64: '/9j/prepared-scan-1.jpg' }]);
  });

  it('AC10: a rejected photo offers "Report without photo", which records without it', async () => {
    await tamperedWithPhoto();
    fakeScans.__failNext(new ScanError('photo-rejected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByText('The photo could not be attached to this scan.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Report without photo' }));
    const done = await screen.findByTestId('action-done');
    expect(done).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM)$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: KEPT }, undefined]);
    // Reported: the kept photo is deleted even though it was not sent.
    expect(reportPhotoFilesControl.removed).toContain(KEPT);
  });

  it('AC10: not-authorized still signs out', async () => {
    const r = await tamperedWithPhoto();
    fakeScans.__failNext(new ScanError('not-authorized'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(fakeAuth.__persisted()).toBeNull();
    expect(reportPhotoFilesControl.removed).toContain(KEPT);
  });

  it('D3: leaving the result deletes the kept photo', async () => {
    const r = await tamperedWithPhoto();
    expect(reportPhotoFilesControl.removed).not.toContain(KEPT);
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    await act(async () => jest.runOnlyPendingTimers());
    expect(reportPhotoFilesControl.removed).toContain(KEPT);
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });

  it('AC11: View captured photo opens the viewer with the status, time, photo and privacy note; Close and back close it', async () => {
    await tamperedWithPhoto();
    await fireEvent.press(screen.getByRole('button', VIEW));
    const viewer = screen.getByTestId('report-photo-viewer');
    expect(viewer).toHaveProp('visible', true);
    const view = within(viewer);
    const image = view.getByRole('image', { name: 'Captured photo of the ID card. Result: Fake ID' });
    expect(image).toHaveProp('source', [{ uri: KEPT }]);
    // Tampered: title and label are both "Fake ID"; the status block also has its icon and the time.
    expect(view.getByTestId('viewer-status')).toHaveAccessibleName(/^Fake ID\. Fake ID\. Checked at \d{1,2}:\d{2} (AM|PM)$/);
    expect(view.getAllByText('Fake ID')).toHaveLength(2);
    expect(view.getByText(/^Checked at \d{1,2}:\d{2} (AM|PM)$/)).toBeOnTheScreen();
    expect(view.getByText('This photo stays on this phone unless you tap Report.')).toBeOnTheScreen();
    await fireEvent.press(view.getByRole('button', { name: 'Close photo' }));
    // The Jest Modal renders nothing while hidden.
    expect(screen.queryByTestId('report-photo-viewer')).toBeNull();
    await fireEvent.press(screen.getByRole('button', VIEW));
    // Android back button.
    await act(async () => screen.getByTestId('report-photo-viewer').props.onRequestClose());
    expect(screen.queryByTestId('report-photo-viewer')).toBeNull();
    // Viewing never sends anything.
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });
});

describe('off-site check (off-site-vending-report AC4)', () => {
  it('a vendor checked far from their pin: warning, and the follow-up already logged', async () => {
    const original = fakeScans.verifyQr.bind(fakeScans);
    jest.spyOn(fakeScans, 'verifyQr').mockImplementation(async (...args) => {
      const result = await original(...args);
      return { ...result, offSite: { distanceM: 1240, limitM: 300 }, recorded: { action: 'reported', actionAt: result.checkedAt } };
    });
    await scanned(fakeQr(VALID.id));
    expect(screen.getByTestId('off-site-banner')).toBeOnTheScreen();
    expect(screen.getByText('Not in designated area')).toBeOnTheScreen();
    expect(
      screen.getByText("1.2 km from the vendor's pinned business location (limit 300 m). Logged to Inspection Reports."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Log Verified Inspection' })).toBeNull();
    expect(screen.getByTestId('action-done')).toHaveAccessibleName(/^Off-site report logged · /);
  });

  it('a normal check shows no off-site warning', async () => {
    await scanned(fakeQr(VALID.id));
    expect(screen.queryByTestId('off-site-banner')).toBeNull();
  });

  it('a valid check made without a location says the designated area was not checked', async () => {
    const original = fakeScans.verifyQr.bind(fakeScans);
    jest.spyOn(fakeScans, 'verifyQr').mockImplementation(async (...args) => original(...args));
    const locationService = jest.requireActual('@/services') as typeof import('@/services');
    jest.spyOn(locationService.locationService, 'scanFix').mockResolvedValue(null);
    // Location not allowed: "location is off".
    locationControl.setPermission({ status: 'denied', canAskAgain: false });
    await scanned(fakeQr(VALID.id));
    expect(screen.getByTestId('area-not-checked')).toHaveTextContent(/^Designated area not checked: location is off\./);
    expect(screen.queryByTestId('off-site-banner')).toBeNull();
  });

  it('location allowed but no position in time: says so instead of "location is off"', async () => {
    const services = jest.requireActual('@/services') as typeof import('@/services');
    jest.spyOn(services.locationService, 'scanFix').mockResolvedValue(null);
    locationControl.setPermission({ status: 'granted' });
    locationControl.setServicesEnabled(true);
    await scanned(fakeQr(VALID.id));
    expect(screen.getByTestId('area-not-checked')).toHaveTextContent(/^Designated area not checked: your position wasn't found in time\./);
  });

  it('the captured ID-card photo can be added to the logged off-site report', async () => {
    const original = fakeScans.verifyQr.bind(fakeScans);
    jest.spyOn(fakeScans, 'verifyQr').mockImplementation(async (...args) => {
      const result = await original(...args);
      return { ...result, offSite: { distanceM: 506, limitM: 300 }, recorded: { action: 'reported', actionAt: result.checkedAt } };
    });
    const send = jest
      .spyOn(fakeScans, 'recordAction')
      .mockImplementation(async () => ({ action: 'reported', actionAt: new Date().toISOString(), withPhoto: true }));
    // The card photo the automatic read took (a candidate), kept when the check comes back off-site.
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    await scanQr(fakeQr(VALID.id));
    reportPhotos.offerCandidate('file:///cache/card-read.jpg', { preferred: true });
    await enterPrintedId(VALID.id);
    await waitFor(() => expect(r.getPathname()).toMatch(/^\/result\//));
    expect(await screen.findByTestId('view-photo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Send captured photo' }));
    await waitFor(() => expect(screen.getByTestId('action-done')).toHaveAccessibleName(/^Off-site report logged · .+ · with photo$/));
    expect(send).toHaveBeenCalledWith(expect.any(String), 'reported', { photoUri: expect.stringMatching(/\.jpg$/) });
    expect(screen.queryByRole('button', { name: 'Send captured photo' })).toBeNull();
    expect(screen.queryByTestId('view-photo')).toBeNull();
  });
});

describe('Pending CI (ci-pending-status AC10–AC14)', () => {
  const PENDING_TEXT =
    "Location pending credit investigation. An inspector must verify this vendor's location on site with CI Location.";

  type Node = { props: Record<string, unknown>; children: (Node | string)[] | null };
  /** testIDs in rendered tree order. */
  function testIdOrder(): string[] {
    const ids: string[] = [];
    const walk = (n: Node | Node[] | string | null) => {
      if (!n || typeof n === 'string') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (typeof n.props.testID === 'string') ids.push(n.props.testID);
      (n.children ?? []).forEach(walk);
    };
    walk(screen.toJSON() as Node | Node[] | null);
    return ids;
  }

  /** Location off: the check runs without a position (`locationChecked: false`). */
  function locationOff() {
    const services = jest.requireActual('@/services') as typeof import('@/services');
    jest.spyOn(services.locationService, 'scanFix').mockResolvedValue(null);
    locationControl.setPermission({ status: 'denied', canAskAgain: false });
  }

  it('AC10: a pending vendor shows the valid banner, the Pending CI pill and the yellow box under the card', async () => {
    fakeScans.__setLocationVerified(VALID.id, false);
    const original = fakeScans.verifyQr.bind(fakeScans);
    jest.spyOn(fakeScans, 'verifyQr').mockImplementation(async (...args) => ({
      ...(await original(...args)),
      fieldChecks: [
        { field: 'vendorId', status: 'match' },
        { field: 'fullName', status: 'match' },
      ],
    }));
    await scanned(fakeQr(VALID.id));
    const banner = screen.getByRole('alert');
    expect(banner).toHaveAccessibleName('Valid & Registered ID. Printed ID matches official Cebu City QR record.');
    expect(screen.getByTestId('status-success')).toBeOnTheScreen();
    const card = within(screen.getByTestId('vendor-card'));
    expect(card.queryByText('Active Pass')).toBeNull();
    expect(card.getByText('Pending CI')).toHaveStyle({
      backgroundColor: Colors.light.warningContainer,
      color: Colors.light.onWarningContainer,
    });
    // The photo border and the expiry keep the success tone.
    expect(card.getByText('Dec 31, 2099')).toHaveStyle({ color: Colors.light.success });
    const box = screen.getByTestId('pending-ci-banner');
    expect(box).toHaveTextContent(PENDING_TEXT, { exact: true });
    expect(box).toHaveStyle({ backgroundColor: Colors.light.warningContainer, borderColor: Colors.light.warning });
    expect(screen.getByTestId('card-checks-match')).toBeOnTheScreen();
    const order = testIdOrder();
    const at = (id: string) => order.indexOf(id);
    expect(at('vendor-card')).toBeGreaterThanOrEqual(0);
    expect(at('pending-ci-banner')).toBeGreaterThan(at('vendor-card'));
    expect(at('card-checks-match')).toBeGreaterThan(at('pending-ci-banner'));
    expect(at('scan-next')).toBeGreaterThan(at('pending-ci-banner'));
    // Validity and the follow-up are unchanged (display only).
    expect(screen.getByRole('button', { name: 'Log Verified Inspection' })).toBeOnTheScreen();
  });

  it.each([
    ['verified', true],
    ['an older backend (no flag)', undefined],
  ] as const)('AC11: %s → Active Pass in success colours, no pending box', async (_label, value) => {
    fakeScans.__setLocationVerified(VALID.id, value);
    await scanned(fakeQr(VALID.id));
    const card = within(screen.getByTestId('vendor-card'));
    expect(card.getByText('Active Pass')).toHaveStyle({
      backgroundColor: Colors.light.successContainer,
      color: Colors.light.onSuccessContainer,
    });
    expect(screen.queryByText('Pending CI')).toBeNull();
    expect(screen.queryByTestId('pending-ci-banner')).toBeNull();
  });

  it('AC12: an expired, unverified vendor stays Expired with no pending box; location not checked still shows', async () => {
    fakeScans.__setLocationVerified(EXPIRED.id, false);
    locationOff();
    await scanned(fakeQr(EXPIRED.id));
    expect(screen.getByText('Accreditation Expired')).toBeOnTheScreen();
    expect(within(screen.getByTestId('vendor-card')).getByText('Expired')).toBeOnTheScreen();
    expect(screen.queryByTestId('pending-ci-banner')).toBeNull();
    expect(screen.queryByText('Pending CI')).toBeNull();
    expect(screen.getByTestId('area-not-checked')).toHaveTextContent(/^Designated area not checked: location is off\./);
  });

  it('AC13: a pending vendor checked off-site shows both the off-site banner and the pending box', async () => {
    fakeScans.__setLocationVerified(VALID.id, false);
    const original = fakeScans.verifyQr.bind(fakeScans);
    jest.spyOn(fakeScans, 'verifyQr').mockImplementation(async (...args) => {
      const result = await original(...args);
      return { ...result, offSite: { distanceM: 412, limitM: 300 }, recorded: { action: 'reported', actionAt: result.checkedAt } };
    });
    await scanned(fakeQr(VALID.id));
    expect(screen.getByTestId('off-site-banner')).toBeOnTheScreen();
    expect(screen.getByTestId('pending-ci-banner')).toHaveTextContent(PENDING_TEXT, { exact: true });
    expect(screen.getByTestId('action-done')).toHaveAccessibleName(/^Off-site report logged · /);
  });

  it('AC14: location not checked is hidden for a pending vendor', async () => {
    fakeScans.__setLocationVerified(VALID.id, false);
    locationOff();
    await scanned(fakeQr(VALID.id));
    expect(screen.getByTestId('pending-ci-banner')).toBeOnTheScreen();
    expect(screen.queryByTestId('area-not-checked')).toBeNull();
  });

  it('AC14: location not checked is unchanged for a verified vendor', async () => {
    locationOff();
    fakeScans.__setLocationVerified(VALID.id, true);
    await scanned(fakeQr(VALID.id));
    expect(screen.queryByTestId('pending-ci-banner')).toBeNull();
    expect(screen.getByTestId('area-not-checked')).toHaveTextContent(
      "Designated area not checked: location is off. Allow location for CityPass Verifier to check that the vendor is within 300 m of their business location.",
      { exact: true },
    );
  });
});
