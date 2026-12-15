/**
 * inspector-reports-log AC19 (note), AC20 (location), AC21 (offline queue), AC22 (no regression)
 * and AC23 (privacy) on the real result screen: real routes, the report outbox provider of the
 * scanner area, the scan fake, the location fake and the in-memory outbox folder. Synthetic data.
 */
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { resetReportOutboxSession } from '@/hooks/use-report-outbox';
import { authService, ScanError, scanService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState, emitAppState } from '../../../../../jest/app-state';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { locationControl, locationModule } from '../../../../../jest/fakes/location';
import { reportOutboxFilesControl } from '../../../../../jest/fakes/report-outbox-files';
import { keptPhotoUri, reportPhotoFilesControl } from '../../../../../jest/fakes/report-photo-files';
import { scanCard } from '../../../../../jest/scan-flow';
import { fakeQr, FAKE_VENDORS, TAMPERED_QR, TEST_INSPECTOR, UNREGISTERED_QR, type FakeAuthService, type FakeScanService } from '../../../../../jest/fakes';
import { REPORT_NOTE_LABEL } from '../ReportNote';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const [VALID, EXPIRED] = FAKE_VENDORS;
const KEPT = keptPhotoUri('scan-1');
const NOT_SENT = 'Not sent yet. It will be sent when you are back online.';

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  cameraControl.reset();
  resetReportOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});
afterEach(() => jest.restoreAllMocks());

async function scanned(token: string) {
  const r = await renderRouter(appRoutes(), { initialUrl: '/' });
  await scanCard(token);
  await waitFor(() => expect(r.getPathname()).toMatch(/^\/result\//));
  return r;
}

const noteField = () => screen.getByLabelText(REPORT_NOTE_LABEL);

describe('note (AC19)', () => {
  it('shown on a reportable result with a counter and a 500-character limit; Report sends the trimmed note', async () => {
    await scanned(UNREGISTERED_QR);
    expect(noteField()).toHaveProp('maxLength', 500);
    expect(screen.getByText('0/500 characters')).toBeOnTheScreen();
    await fireEvent.changeText(noteField(), '  Seen at stall 4  ');
    expect(screen.getByText('19/500 characters')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ note: 'Seen at stall 4' }]);
    // Recorded: the note field is gone.
    expect(screen.queryByLabelText(REPORT_NOTE_LABEL)).toBeNull();
  });

  it('a blank note is not sent (AC22: a plain report is still { scanId, action } only)', async () => {
    await scanned(UNREGISTERED_QR);
    await fireEvent.changeText(noteField(), '    ');
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([undefined]);
  });

  it('with the kept photo, the note travels in the same call', async () => {
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    await fireEvent.changeText(noteField(), 'Card looks reprinted');
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: KEPT, note: 'Card looks reprinted' }]);
  });

  it.each([
    ['valid', () => fakeQr(VALID.id)],
    ['expired', () => fakeQr(EXPIRED.id)],
  ])('%s results show no note field', async (_, token) => {
    await scanned(token());
    expect(screen.queryByLabelText(REPORT_NOTE_LABEL)).toBeNull();
  });
});

describe('location (AC20)', () => {
  it('granted with a fix: Report sends reportLocation rounded to 5 decimals', async () => {
    locationControl.setLastKnown({ lat: 10.2936149, lng: 123.9024512, accuracy: 8.04 });
    await scanned(UNREGISTERED_QR);
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ location: { lat: 10.29361, lng: 123.90245, accuracyM: 8 } }]);
  });

  it('denied: no location, no prompt, and the report is sent', async () => {
    locationControl.setPermission({ status: 'denied', canAskAgain: false });
    locationControl.setLastKnown({ lat: 10.29, lng: 123.9, accuracy: 5 });
    await scanned(UNREGISTERED_QR);
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([undefined]);
    expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('undetermined: asked once, on the first scan, after a short reason; a denial is not asked again (off-site-vending-report)', async () => {
    // The in-app reason comes first; "Continue" leads to the system prompt.
    const reason = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[0]?.onPress?.());
    locationControl.setPermission({ status: 'undetermined' });
    locationControl.setRequestResult({ status: 'denied', canAskAgain: false });
    const r = await scanned(UNREGISTERED_QR);
    expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(reason).toHaveBeenCalledTimes(1);
    expect(reason.mock.calls[0][0]).toBe("Check the vendor's designated area");
    expect(reason.mock.invocationCallOrder[0]).toBeLessThan(locationModule.requestForegroundPermissionsAsync.mock.invocationCallOrder[0]);

    // After the denial: Report and the next scan ask nothing.
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('action-done');
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    await scanCard(TAMPERED_QR);
    await fireEvent.press(await screen.findByRole('button', { name: 'Report Invalid ID' }));
    await waitFor(() => expect(fakeScans.__calls.recordAction).toHaveLength(2));
    expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(reason).toHaveBeenCalledTimes(1);
  });
});

describe('offline queue (AC21, AC23)', () => {
  it('network failure: "Not sent yet" with Send now, no Report button; the item and its photo are in the outbox', async () => {
    locationControl.setLastKnown({ lat: 10.29361, lng: 123.90245, accuracy: 12 });
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    await fireEvent.changeText(noteField(), 'Seen at stall 4');
    fakeScans.__failNext(new ScanError('network'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByTestId('report-not-sent')).toHaveTextContent(NOT_SENT);
    expect(screen.getByTestId('report-not-sent')).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(screen.getByRole('button', { name: 'Send now' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Report Invalid ID' })).toBeNull();
    expect(screen.queryByLabelText(REPORT_NOTE_LABEL)).toBeNull();
    // Kept in the outbox folder only (the app cache), with the prepared photo.
    expect(reportOutboxFilesControl.names()).toEqual(['scan-1.jpg', 'scan-1.json']);
    expect(reportOutboxFilesControl.photo('scan-1')).toBe('/9j/prepared-scan-1.jpg');
    expect(reportOutboxFilesControl.meta('scan-1')).toMatchObject({
      scanId: 'scan-1',
      ownerUid: TEST_INSPECTOR.id,
      status: 'tampered',
      label: 'Fake ID',
      note: 'Seen at stall 4',
      location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 },
      hasPhoto: true,
      lastOutcome: 'retry',
      lastError: 'network',
    });
    // Queuing alone sends nothing more.
    expect(fakeScans.__calls.recordAction).toHaveLength(1);
  });

  it('foreground resend: sent once and removed; the kept photo is deleted; the history shows "Reported · <time> · with photo"', async () => {
    const r = await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    fakeScans.__failNext(new ScanError('upload'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await screen.findByTestId('report-not-sent');

    await emitAppState('active');
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM) · with photo$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: KEPT }, { photoBase64: '/9j/prepared-scan-1.jpg' }]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
    expect(reportPhotoFilesControl.removed).toContain(KEPT);
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toHaveLength(2);

    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    await fireEvent.press(await screen.findByTestId('tab-results'));
    // The history entry opens the result in its recorded state.
    await fireEvent.press(await screen.findByTestId('history-scan-1'));
    await waitFor(() => expect(r.getPathname()).toBe('/result/scan-1'));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM) · with photo$/);
  });

  it('lost response: Send now that gets already-recorded is treated as sent', async () => {
    await scanned(UNREGISTERED_QR);
    fakeScans.__failNext(new ScanError('network'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    await screen.findByTestId('report-not-sent');
    fakeScans.__markRecorded('scan-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Send now' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · /);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('rejected photo on a resend offers "Send without photo", which sends the note without the photo', async () => {
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    await fireEvent.changeText(noteField(), 'n1');
    fakeScans.__failNext(new ScanError('network'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await screen.findByTestId('report-not-sent');
    fakeScans.__failNext(new ScanError('photo-rejected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Send now' }));
    const without = await screen.findByRole('button', { name: 'Send without photo' });
    expect(screen.getByTestId('action-error')).toHaveTextContent('The photo could not be attached to this scan.');
    await fireEvent.press(without);
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM)$/);
    expect(fakeScans.__calls.recordActionOptions.at(-1)).toEqual({ note: 'n1' });
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('final rejection (not-found): the item and its photo are deleted and the reason is shown', async () => {
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    fakeScans.__failNext(new ScanError('network'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await screen.findByTestId('report-not-sent');
    fakeScans.__failNext(new ScanError('not-found'));
    await fireEvent.press(screen.getByRole('button', { name: 'Send now' }));
    expect(await screen.findByTestId('action-error')).toHaveTextContent('This scan is no longer on record.');
    expect(reportOutboxFilesControl.names()).toEqual([]);
    expect(screen.queryByTestId('report-not-sent')).toBeNull();
  });

  it('a refusal that is not a connection problem is not queued (shown as before)', async () => {
    await scanned(UNREGISTERED_QR);
    fakeScans.__failNext(new ScanError('not-owner'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Unregistered ID' }));
    expect(await screen.findByTestId('action-error')).toHaveTextContent('Only the person who made this scan can record its follow-up.');
    expect(screen.getByRole('button', { name: 'Report Unregistered ID' })).toBeOnTheScreen();
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('a photo that cannot be prepared for the queue falls back to "Retry report" (nothing kept)', async () => {
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    fakeScans.__failNext(new ScanError('upload'));
    fakeScans.__failNextPrepare();
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByRole('button', { name: 'Retry report' })).toBeOnTheScreen();
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('privacy (AC23): no upload without a Report tap', async () => {
    await scanned(TAMPERED_QR);
    await screen.findByTestId('view-photo');
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });
});
