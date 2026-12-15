import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, ScanError, scanService } from '@/services';
import { formatManilaToday } from '@/utils/dates';
import * as scanHistory from '@/utils/scan-history';

import { CAMERA_MESSAGES } from '@/screens/scanner/Scanner/Viewfinder';

import { PRINTED_ID_TITLE } from '@/screens/scanner/Scanner/PrintedIdCard';
import { AUTO_READ_RETRY_MS } from '@/screens/scanner/Scanner/ScannerScreen';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { keptPhotoUri, reportPhotoFilesControl } from '../../../../../jest/fakes/report-photo-files';
import { textRecognitionControl } from '../../../../../jest/fakes/text-recognition';
import {
  BAD_SIGNATURE_QR,
  fakeQr,
  FAKE_VENDORS,
  TAMPERED_QR,
  TEST_INSPECTOR,
  UNREGISTERED_QR,
  type FakeAuthService,
  type FakeScanService,
} from '../../../../../jest/fakes';
import { enterPrintedId, scanCard } from '../../../../../jest/scan-flow';

// Native always reports a camera; the web check (`camera.web.ts`) is unit tested separately.
let mockCameraAvailable = true;
jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => mockCameraAvailable,
}));

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const VALID = FAKE_VENDORS[0];

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  cameraControl.reset();
  cameraControl.requestPermission.mockClear();
  mockCameraAvailable = true;
  fakeAuth.__signInAs(TEST_INSPECTOR);
});
afterEach(() => jest.restoreAllMocks());

async function openScanner() {
  const r = await renderRouter(appRoutes(), { initialUrl: '/' });
  expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
  return r;
}

async function scan(data: string) {
  await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data });
}

describe('Scanner layout (AC3)', () => {
  it('shows the header, viewfinder pills and the whole-ID frame; no manual Vendor ID entry (remove-manual-entry AC1)', async () => {
    await openScanner();
    expect(screen.getByText('CityPass Verifier')).toBeOnTheScreen();
    expect(screen.getByText('Cebu City Field Inspector')).toBeOnTheScreen();
    expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();
    expect(screen.getByText('Fit the whole ID card inside the frame')).toBeOnTheScreen();
    expect(screen.getByText(`Online check · ${formatManilaToday(new Date())}`)).toBeOnTheScreen();
    // A large portrait card frame (most of the preview), not a small QR square: the whole ID is held in view.
    expect(screen.getByTestId('id-frame')).toHaveStyle({ height: '80%', aspectRatio: 54 / 86 });
    expect(screen.queryByTestId('reticle')).toBeNull();
    expect(screen.getByTestId('viewfinder')).toHaveStyle({ aspectRatio: 2 / 3 });
    expect(screen.queryByText('Verify Printed ID')).toBeNull();
    expect(screen.queryByText('Scan the QR code or enter the Vendor ID printed on the card.')).toBeNull();
    expect(screen.queryByLabelText('Vendor ID')).toBeNull();
  });

  it('the camera scans QR codes only', async () => {
    await openScanner();
    expect(screen.getByTestId('camera')).toHaveProp('barcodeScannerSettings', { barcodeTypes: ['qr'] });
  });
});

describe('camera states (AC4)', () => {
  it('loading while the permission is unknown', async () => {
    cameraControl.setPermission(null);
    await openScanner();
    expect(screen.getByTestId('camera-loading')).toBeOnTheScreen();
    expect(screen.getByText('Starting camera…')).toBeOnTheScreen();
    expect(screen.queryByTestId('camera')).toBeNull();
  });

  it('not yet asked: "Allow camera" requests permission, then the camera starts', async () => {
    cameraControl.setPermission({ granted: false, status: 'undetermined' });
    await openScanner();
    expect(screen.getByText('Allow camera access to scan vendor ID QR codes.')).toBeOnTheScreen();
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Allow camera' }));
    expect(cameraControl.requestPermission).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });

  it('denied (native): explanation and "Open settings"', async () => {
    cameraControl.setPermission({ granted: false, status: 'denied', canAskAgain: false });
    await openScanner();
    expect(screen.getByTestId('camera-denied')).toBeOnTheScreen();
    expect(screen.getByText(CAMERA_MESSAGES.deniedNative)).toBeOnTheScreen();
    expect(CAMERA_MESSAGES.deniedNative).toBe('Camera access is off. Turn it on in Settings to scan QR codes.');
    expect(screen.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Allow camera' })).toBeNull();
  });

  it('no camera (web isAvailableAsync false): tells the user to use a device with a camera', async () => {
    mockCameraAvailable = false;
    await openScanner();
    expect(await screen.findByText(CAMERA_MESSAGES.unavailable)).toBeOnTheScreen();
    expect(CAMERA_MESSAGES.unavailable).toBe("No camera found. Use a phone or computer with a camera to scan the ID's QR code.");
    expect(CAMERA_MESSAGES.unavailable).not.toMatch(/Vendor ID/);
    expect(screen.queryByLabelText('Vendor ID')).toBeNull();
    expect(screen.queryByTestId('camera')).toBeNull();
  });

  it('camera messages never point to manual Vendor ID entry (remove-manual-entry AC5)', () => {
    expect(CAMERA_MESSAGES.deniedWeb).toBe("Camera access is blocked. Allow the camera in your browser's site settings, then reload the page.");
    for (const message of Object.values(CAMERA_MESSAGES)) {
      expect(message).not.toMatch(/Vendor ID below|enter the Vendor ID/i);
    }
  });

  it('mount error: message and "Try again" remounts the camera', async () => {
    await openScanner();
    await fireEvent(screen.getByTestId('camera'), 'mountError', { message: 'busy' });
    expect(screen.getByTestId('camera-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('camera')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByTestId('camera')).toBeOnTheScreen();
  });

  it('the torch appears once the camera runs and toggles enableTorch', async () => {
    await openScanner();
    expect(screen.queryByTestId('torch')).toBeNull();
    expect(screen.getByTestId('camera')).toHaveProp('enableTorch', false);
    await fireEvent(screen.getByTestId('camera'), 'cameraReady');
    await fireEvent.press(screen.getByRole('button', { name: 'Turn flashlight on' }));
    expect(screen.getByTestId('camera')).toHaveProp('enableTorch', true);
    await fireEvent.press(screen.getByRole('button', { name: 'Turn flashlight off' }));
    expect(screen.getByTestId('camera')).toHaveProp('enableTorch', false);
  });

  it('the camera is unmounted while another tab is focused', async () => {
    await openScanner();
    expect(screen.getByTestId('camera')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('tab-results'));
    expect(await screen.findByText('No scans yet')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('camera')).toBeNull());
    await fireEvent.press(screen.getByTestId('tab-scanner'));
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });
});

describe('scan flow (AC5)', () => {
  it('a QR seen repeatedly opens the printed-ID step once; the check shows "Checking", then the result opens', async () => {
    const r = await openScanner();
    await scan(fakeQr(VALID.id));
    await scan(fakeQr(VALID.id));
    await scan(fakeQr(FAKE_VENDORS[1].id)); // nothing new while the step is open
    expect(screen.getAllByText(PRINTED_ID_TITLE)).toHaveLength(1);
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    const hold = fakeScans.__hold();
    await enterPrintedId(VALID.id);
    expect(screen.getByRole('button', { name: 'Checking' })).toBeBusy();
    await scan(fakeQr(FAKE_VENDORS[1].id)); // nor while its check is in flight
    await act(async () => hold.release());
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toEqual([fakeQr(VALID.id)]);
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual([VALID.id]);
    expect(r.getPathname()).toBe('/result/scan-1');
  });

  it('non-CityPass text is checked at once (no printed-ID step): "Checking…", then Fake ID', async () => {
    await openScanner();
    const hold = fakeScans.__hold();
    await scan(TAMPERED_QR);
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
    expect(screen.getByTestId('checking-overlay')).toBeOnTheScreen();
    expect(screen.getByText('Checking…')).toBeOnTheScreen();
    await act(async () => hold.release());
    expect(await screen.findByText('Fake ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toEqual([TAMPERED_QR]);
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual([undefined]);
  });

  it('a network error keeps the step open with the banner; Check can be retried', async () => {
    await openScanner();
    fakeScans.__failNext(new ScanError('network'));
    await scan(fakeQr(VALID.id));
    await enterPrintedId(VALID.id);
    expect(await screen.findByText('Could not reach the registry. Check your connection and try again.')).toBeOnTheScreen();
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    expect(screen.getByLabelText('Printed Vendor ID')).toHaveProp('value', VALID.id);
    await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toHaveLength(2);
  });

  it('after Cancel, the same code waits 3 s; a different code is accepted at once', async () => {
    // renderRouter runs on Jest's fake timers: move the fake clock.
    await openScanner();
    let now = Date.now();
    await scan(fakeQr(VALID.id));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
    // Same code again within 3 s: ignored.
    now += 2000;
    jest.setSystemTime(now);
    await scan(fakeQr(VALID.id));
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
    // After 3 s it is accepted again.
    now += 1500;
    jest.setSystemTime(now);
    await scan(fakeQr(VALID.id));
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    await scan(fakeQr(FAKE_VENDORS[1].id));
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
  });

  it('a different code is accepted right after a failure', async () => {
    await openScanner();
    fakeScans.__failNext(new ScanError('network'));
    await scan(TAMPERED_QR);
    expect(await screen.findByTestId('scan-error')).toBeOnTheScreen();
    await scan(fakeQr(VALID.id));
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
  });

  it('the error banner can be dismissed', async () => {
    await openScanner();
    fakeScans.__failNext(new ScanError('network'));
    await scan(TAMPERED_QR);
    await fireEvent.press(within(await screen.findByTestId('scan-error')).getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByTestId('scan-error')).toBeNull();
  });

  it('permission-denied from the server signs out with the not-authorized message', async () => {
    const r = await openScanner();
    fakeScans.__failNext(new ScanError('not-authorized'));
    await scanCard(fakeQr(VALID.id));
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass scanner.');
    expect(r.getPathname()).toBe('/login');
    expect(fakeAuth.__persisted()).toBeNull();
  });
});

describe('printed-ID step (printed-id-match AC1)', () => {
  it('a CityPass QR opens the step: empty field, placeholder, Check and Cancel; no standalone entry is shown; scanning pauses', async () => {
    await openScanner();
    await scan(fakeQr(VALID.id));
    const step = within(screen.getByTestId('printed-id-step'));
    expect(step.getByRole('header', { name: PRINTED_ID_TITLE })).toBeOnTheScreen();
    const field = step.getByLabelText('Printed Vendor ID');
    expect(field).toHaveProp('value', '');
    expect(field).toHaveProp('placeholder', 'CEB-VND-2026-0418');
    expect(field).toHaveProp('autoCapitalize', 'characters');
    expect(field).toHaveProp('autoCorrect', false);
    expect(step.getByRole('button', { name: 'Check' })).toBeOnTheScreen();
    expect(step.getByRole('button', { name: 'Cancel / Scan again' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('scanner-screen')).queryByText('Verify Printed ID')).toBeNull();
    // Scanning pauses: another QR is ignored (the handler stays set so Android does not rebind the camera).
    await scan(fakeQr(FAKE_VENDORS[1].id));
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    expect(screen.getByTestId('printed-id-step')).toBeOnTheScreen();
    expect(screen.getByText('QR scanned · enter the printed ID')).toBeOnTheScreen();
  });

  it('a QR with a CityPass shape but a bad signature also asks for the printed ID, then fails', async () => {
    await openScanner();
    await scanCard(BAD_SIGNATURE_QR, VALID.id);
    expect(await screen.findByText('Fake ID')).toBeOnTheScreen();
    expect(screen.getByText('Fake Details')).toBeOnTheScreen();
  });

  it.each(['CEB-VND-26-1', 'CEB-VND-2026-0000', '', 'not an id'])('malformed %p shows the inline error and makes no call', async (value) => {
    await openScanner();
    await scan(fakeQr(VALID.id));
    await enterPrintedId(value);
    expect(within(screen.getByTestId('printed-id-step')).getByRole('alert')).toHaveTextContent('Enter an ID like CEB-VND-2026-0418.');
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    // Typing clears the error.
    await fireEvent.changeText(screen.getByLabelText('Printed Vendor ID'), 'CEB');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the Return key submits a trimmed, upper-cased ID', async () => {
    const r = await openScanner();
    await scan(fakeQr(VALID.id));
    await fireEvent.changeText(screen.getByLabelText('Printed Vendor ID'), `  ${VALID.id.toLowerCase()} `);
    await fireEvent(screen.getByLabelText('Printed Vendor ID'), 'submitEditing');
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual([VALID.id]);
    expect(r.getPathname()).toBe('/result/scan-1');
  });

  it('Cancel / Scan again discards the QR and resumes the camera', async () => {
    await openScanner();
    await scan(fakeQr(VALID.id));
    await fireEvent.changeText(screen.getByLabelText('Printed Vendor ID'), 'CEB-VND-2026');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    expect(screen.queryByTestId('printed-id-step')).toBeNull();
    expect(screen.queryByText('Verify Printed ID')).toBeNull();
    expect(screen.getByTestId('camera')).toHaveProp('onBarcodeScanned', expect.any(Function));
    expect(screen.getByText('Fit the whole ID card inside the frame')).toBeOnTheScreen();
    await scan(fakeQr(FAKE_VENDORS[1].id));
    // A fresh step: the earlier typing is gone.
    expect(screen.getByLabelText('Printed Vendor ID')).toHaveProp('value', '');
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
  });

  it('a printed ID that differs from the QR gives the Fake ID Card result', async () => {
    await openScanner();
    await scanCard(fakeQr(VALID.id), 'CEB-VND-2026-0135');
    expect(await screen.findByText('Fake ID Card')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual(['CEB-VND-2026-0135']);
  });
});

/**
 * scan-report-photo AC7: which captured photo is kept for a report. Synthetic vendors and OCR lines
 * only; the file operations are the Jest fake (`reportPhotoFilesControl`).
 */
describe('report photo retention (scan-report-photo AC7)', () => {
  type CardVendor = { id: string; fullName: string; associationName: string; businessType: string; expiryDate: string };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const printedDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${MONTHS[m - 1]} ${d}, ${y}`;
  };
  const defaultPhoto = cameraControl.takePictureAsync.getMockImplementation();
  const RETRIES_DONE = { timeout: 4000 };
  const VIEW_PHOTO = { name: 'View captured photo of the ID card' };

  const cardLines = (v: CardVendor, printedId: string = v.id) => [
    'CEBU CITY HALL — CITYPASS',
    `ID NO: ${printedId}`,
    v.fullName.toUpperCase(),
    v.associationName,
    v.businessType.toUpperCase(),
    'Sample Issuer',
    'Cebu City Mayor',
    `Valid Until: ${printedDate(v.expiryDate)}`,
  ];

  /** Distinct URIs for the next `count` photos. */
  function photos(count: number): string[] {
    const uris = Array.from({ length: count }, (_, i) => `file:///cache/Camera/r${i + 1}.jpg`);
    uris.forEach((uri) => cameraControl.takePictureAsync.mockResolvedValueOnce({ uri, width: 1200, height: 1600 }));
    return uris;
  }

  async function scanWithCard(qr: string, reads: (string[] | Error)[]) {
    reads.forEach((read) => textRecognitionControl.queueRead(read));
    const r = await openScanner();
    await fireEvent(screen.getByTestId('camera'), 'cameraReady');
    await scan(qr);
    return r;
  }

  beforeEach(() => {
    textRecognitionControl.reset();
    textRecognitionControl.setSupported(true);
  });
  afterEach(() => {
    // `mockClear` (cameraControl.reset) keeps unused "once" photos: drop them so tests stay independent.
    cameraControl.takePictureAsync.mockReset();
    if (defaultPhoto) cameraControl.takePictureAsync.mockImplementation(defaultPhoto);
  });
  afterAll(() => textRecognitionControl.reset());

  it.each([
    ['valid', FAKE_VENDORS[0], 'Valid & Registered ID'],
    ['expired', FAKE_VENDORS[1], 'Accreditation Expired'],
  ] as const)('a %s check deletes every photo taken and keeps none', async (_, vendor, title) => {
    const uris = photos(2);
    await scanWithCard(fakeQr(vendor.id), [['blurry'], cardLines(vendor)]);
    expect(await screen.findByText(title, {}, RETRIES_DONE)).toBeOnTheScreen();
    expect([...reportPhotoFilesControl.removed].sort()).toEqual(uris);
    expect(reportPhotoFilesControl.adopted).toEqual([]);
    expect(screen.queryByRole('button', VIEW_PHOTO)).toBeNull();
  });

  it.each([
    ['id-mismatch', fakeQr(FAKE_VENDORS[0].id), FAKE_VENDORS[0], 'CEB-VND-2026-0777', 'Fake ID Card'],
    ['not-registered', UNREGISTERED_QR, FAKE_VENDORS[0], 'CEB-VND-2026-9999', 'Unregistered / Not Found'],
    ['revoked', fakeQr(FAKE_VENDORS[2].id), FAKE_VENDORS[2], FAKE_VENDORS[2].id, 'Pass Revoked'],
    ['mismatch', fakeQr(FAKE_VENDORS[3].id), FAKE_VENDORS[3], FAKE_VENDORS[3].id, 'QR Does Not Match Record'],
    ['tampered (bad signature)', BAD_SIGNATURE_QR, FAKE_VENDORS[0], FAKE_VENDORS[0].id, 'Fake ID'],
  ] as const)('%s keeps exactly one photo for that scan; every other photo is deleted', async (_, qr, vendor, printedId, title) => {
    const uris = photos(2);
    const r = await scanWithCard(qr, [['blurry'], cardLines(vendor, printedId)]);
    expect(await screen.findByText(title, {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/result/scan-1');
    expect(reportPhotoFilesControl.adopted).toEqual([[uris[1], 'scan-1']]);
    expect(reportPhotoFilesControl.removed).toEqual([uris[0]]);
    expect(await screen.findByRole('button', VIEW_PHOTO)).toBeOnTheScreen();
  });

  it('Cancel / Scan again deletes the kept candidate', async () => {
    const uris = photos(3);
    await scanWithCard(fakeQr(VALID.id), [['blurry'], [`ID NO: ${VALID.id}`], ['glare']]);
    // Wait for the "couldn't read" panel (Cancel is also shown while reading).
    await screen.findByRole('button', { name: 'Try again' }, RETRIES_DONE);
    expect(reportPhotoFilesControl.removed).toEqual([uris[0], uris[2]]);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    expect([...reportPhotoFilesControl.removed].sort()).toEqual(uris);
    expect(reportPhotoFilesControl.adopted).toEqual([]);
  });

  it('typed fallback after failed auto reads keeps the last auto photo for a reportable result', async () => {
    const uris = photos(3);
    await scanWithCard(fakeQr(VALID.id), [['blurry'], [`ID NO: ${VALID.id}`], ['glare']]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Type the printed ID instead' }, RETRIES_DONE));
    await enterPrintedId('CEB-VND-2026-0777');
    expect(await screen.findByText('Fake ID Card')).toBeOnTheScreen();
    expect(reportPhotoFilesControl.adopted).toEqual([[uris[1], 'scan-1']]);
    expect(await screen.findByRole('button', VIEW_PHOTO)).toBeOnTheScreen();
  });

  it('a non-CityPass QR takes one photo in parallel, without delaying the check, and attaches it to the tampered scan', async () => {
    let resolvePhoto: (value: { uri: string; width: number; height: number }) => void = () => undefined;
    cameraControl.takePictureAsync.mockImplementationOnce(() => new Promise((resolve) => (resolvePhoto = resolve)));
    const r = await scanWithCard(TAMPERED_QR, []);
    // The check ran and the result opened while the photo was still being taken.
    expect(await screen.findByText('Fake ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toEqual([TAMPERED_QR]);
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', VIEW_PHOTO)).toBeNull();
    await act(async () => resolvePhoto({ uri: 'file:///cache/Camera/unverified.jpg', width: 1200, height: 1600 }));
    expect(reportPhotoFilesControl.adopted).toEqual([['file:///cache/Camera/unverified.jpg', 'scan-1']]);
    expect(await screen.findByRole('button', VIEW_PHOTO)).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/result/scan-1');
  });

  it('a non-CityPass QR whose photo fails still shows the result, with no photo and no message', async () => {
    cameraControl.takePictureAsync.mockRejectedValueOnce(new Error('camera busy'));
    await scanWithCard(TAMPERED_QR, []);
    expect(await screen.findByText('Fake ID')).toBeOnTheScreen();
    expect(screen.queryByRole('button', VIEW_PHOTO)).toBeNull();
    expect(screen.queryByTestId('scan-error')).toBeNull();
  });

  it('the photo is never part of a ScanResult in history, and no upload happens without Report', async () => {
    const history = jest.spyOn(scanHistory, 'addScan');
    photos(1);
    await scanWithCard(fakeQr(FAKE_VENDORS[2].id), [cardLines(FAKE_VENDORS[2])]);
    expect(await screen.findByText('Pass Revoked', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(history).toHaveBeenCalled();
    for (const [, result] of history.mock.calls) {
      expect(JSON.stringify(result)).not.toMatch(/file:\/\/|report-photos/);
    }
    expect(fakeScans.__calls.recordAction).toEqual([]);
    expect(keptPhotoUri('scan-1')).toBe('file:///cache/report-photos/scan-1.jpg');
  });
});

describe('no card zoom (remove-card-auto-zoom AC1, AC2)', () => {
  // renderRouter runs Jest's fake timers (Date.now included): advance the fake clock.
  const pause = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  const zoomProp = () => screen.getByTestId('camera').props.zoom as number | undefined;

  beforeEach(() => {
    textRecognitionControl.reset();
    textRecognitionControl.setSupported(true);
  });
  afterAll(() => textRecognitionControl.reset());

  it('never zooms the camera, and takes the first card photo at once', async () => {
    ['blurry', 'blurry', 'blurry'].forEach((t) => textRecognitionControl.queueRead([t]));
    await openScanner();
    await fireEvent(screen.getByTestId('camera'), 'cameraReady');
    expect(zoomProp() ?? 0).toBe(0);
    const started = Date.now();
    const qr = fakeQr(VALID.id);
    // A small, off-centre card: the old auto-zoom would have zoomed in for this.
    const bounds = { origin: { x: 40, y: 60 }, size: { width: 12, height: 12 } };
    await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: qr, bounds });
    await waitFor(() => expect(cameraControl.takePictureAsync).toHaveBeenCalled(), { timeout: 3000 });
    // No fit wait: the old auto-zoom held the first photo while it zoomed (up to 1.5 s).
    expect(Date.now() - started).toBeLessThan(200);
    expect(Date.now() - started).toBeLessThan(AUTO_READ_RETRY_MS);
    // Later attempts still pause AUTO_READ_RETRY_MS before their photo.
    await pause(AUTO_READ_RETRY_MS - 200);
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    await pause(400);
    await waitFor(() => expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(2));
    for (let i = 0; i < 10; i += 1) {
      await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: qr, bounds });
      await pause(200);
      expect(zoomProp() ?? 0).toBe(0);
    }
    await fireEvent.press(await screen.findByRole('button', { name: 'Cancel / Scan again' }, { timeout: 6000 }));
    expect(zoomProp() ?? 0).toBe(0);
  }, 20000);
});
