/**
 * printed-id-match Amendments A + B: after a CityPass QR the card front is photographed, read on the
 * device and checked automatically (no Capture / Check buttons). Synthetic data only.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, scanService, ScanError } from '@/services';
import { CARD_CHECK_INVALID_MESSAGE } from '@/hooks/use-pass-check';

import {
  CARD_CHECKING_TITLE,
  CARD_OCR_FAILED_MESSAGE,
  CARD_READING_MESSAGE,
  CARD_READING_TITLE,
  CARD_RESTART_NOTICE,
  CARD_UNREADABLE_MESSAGE,
  CARD_UNREADABLE_TITLE,
} from '@/screens/scanner/Scanner/CardCapture';
import { PRINTED_ID_TITLE } from '@/screens/scanner/Scanner/PrintedIdCard';
import { AUTO_READ_ATTEMPTS, AUTO_READ_RETRY_MS, CARD_CHECK_FAILED } from '@/screens/scanner/Scanner/ScannerScreen';
import { CARD_GUIDE_TEXT } from '@/screens/scanner/Scanner/Viewfinder';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { reportPhotoFilesControl } from '../../../../../jest/fakes/report-photo-files';
import { textRecognitionControl, textRecognitionModule } from '../../../../../jest/fakes/text-recognition';
import { fakeQr, FAKE_VENDORS, TEST_INSPECTOR, type FakeAuthService, type FakeScanService } from '../../../../../jest/fakes';
import { enterPrintedId } from '../../../../../jest/scan-flow';

jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => true,
}));

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const VALID = FAKE_VENDORS[0]; // Alpha Testvendor, valid until 2099-12-31
const OTHER = FAKE_VENDORS[1];
const PHOTO = 'file:///cache/Camera/test-photo.jpg';
/** Gives the next `count` photos distinct URIs (`…/p1.jpg`, `…/p2.jpg`, …) and returns them. */
function distinctPhotos(count: number): string[] {
  const uris = Array.from({ length: count }, (_, i) => `file:///cache/Camera/p${i + 1}.jpg`);
  uris.forEach((uri) => cameraControl.takePictureAsync.mockResolvedValueOnce({ uri, width: 1200, height: 1600 }));
  return uris;
}

/** Synthetic OCR lines for the front of `VALID`'s printed card. */
const VALID_CARD_LINES = [
  'CEBU CITY HALL — CITYPASS',
  'CEBU CITY VENDORS ACCREDITATION',
  `ID NO: ${VALID.id.replace(/0/g, 'O')}`,
  VALID.fullName.toUpperCase(),
  VALID.associationName,
  VALID.businessType.toUpperCase(),
  'Sample Issuer',
  'Cebu City Mayor',
  'Valid Until: Dec 31, 2099',
];

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  cameraControl.reset();
  textRecognitionControl.reset();
  textRecognitionControl.setSupported(true);
  fakeAuth.__signInAs(TEST_INSPECTOR);
});
afterAll(() => textRecognitionControl.reset());

/** Long enough for every automatic retry (AUTO_READ_ATTEMPTS photos, 0.8 s apart). */
const RETRIES_DONE = { timeout: 4000 };

/** Queues what OCR reads for the next photos, then opens the Scanner and scans `qr`. */
async function scanWithCard(reads: (string[] | Error)[], qr = fakeQr(VALID.id)) {
  reads.forEach((read) => textRecognitionControl.queueRead(read));
  const r = await renderRouter(appRoutes(), { initialUrl: '/' });
  expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
  await fireEvent(screen.getByTestId('camera'), 'cameraReady');
  await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: qr });
  return r;
}

/** Waits for the "Couldn't read the card" panel after every automatic read failed. */
async function unreadablePanel() {
  return within(await screen.findByTestId('card-capture-step', {}, RETRIES_DONE)).findByText(CARD_UNREADABLE_TITLE, {}, RETRIES_DONE);
}

describe('automatic capture and check (AC1d, AC1f)', () => {
  it('a readable card goes straight to the result: photo taken, read, deleted and checked with no button press', async () => {
    const r = await scanWithCard([VALID_CARD_LINES]);
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1);
    // Read with the photo kept for a possible report; a valid result deletes it (scan-report-photo D3).
    expect(textRecognitionModule.readCardPhoto).toHaveBeenCalledWith(PHOTO, { keep: true });
    expect(reportPhotoFilesControl.removed).toEqual([PHOTO]);
    expect(reportPhotoFilesControl.adopted).toEqual([]);
    expect(fakeScans.__calls.verifyQrCards).toEqual([
      {
        vendorId: VALID.id,
        fullName: 'ALPHA TESTVENDOR',
        associationName: VALID.associationName,
        businessType: 'DRY GOODS',
        expiryDate: '2099-12-31',
      },
    ]);
    const list = within(screen.getByTestId('card-checks-match'));
    expect(list.getByText('Card details match the QR')).toBeOnTheScreen();
    expect(list.getAllByText('✓')).toHaveLength(5);
    expect(r.getPathname()).toBe('/result/scan-1');
  });

  it('there is no Capture button, review panel or Check button in the card flow', async () => {
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    await unreadablePanel();
    expect(screen.queryByRole('button', { name: 'Capture ID card' })).toBeNull();
    expect(screen.queryByTestId('card-review')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
  });

  it('barcode scanning stays enabled during the card step (no camera rebind before the photo) but barcodes are ignored', async () => {
    // expo-camera derives `barcodeScannerEnabled` from `onBarcodeScanned`; toggling it makes Android
    // unbind and rebind the camera right as the photo is taken, which fails the capture.
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    const camera = screen.getByTestId('camera');
    expect(screen.getByTestId('card-capture-step')).toBeOnTheScreen();
    expect(camera.props.onBarcodeScanned).toEqual(expect.any(Function));
    await fireEvent(camera, 'barcodeScanned', { type: 'qr', data: fakeQr(OTHER.id) });
    await unreadablePanel();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(AUTO_READ_ATTEMPTS);
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    expect(screen.getByTestId('camera').props.onBarcodeScanned).toEqual(expect.any(Function));
  });

  it('the viewfinder shows the card guide while reading, never "enter the printed ID"', async () => {
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    expect(screen.getByTestId('card-guide')).toHaveStyle({ borderStyle: 'dashed', height: '80%' });
    expect(screen.queryByTestId('id-frame')).toBeNull();
    expect(screen.getByText(CARD_GUIDE_TEXT)).toBeOnTheScreen();
    expect(screen.queryByText('QR scanned · enter the printed ID')).toBeNull();
    await unreadablePanel();
  });

  it('an unreadable first photo is retried automatically and the second, readable one is checked', async () => {
    const photos = distinctPhotos(2);
    await scanWithCard([['glare'], VALID_CARD_LINES]);
    expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(2);
    // Both photos deleted: the first when the second replaced it, the second for the valid result.
    expect([...reportPhotoFilesControl.removed].sort()).toEqual(photos);
    expect(fakeScans.__calls.verifyQr).toHaveLength(1);
  });
});

describe('unreadable card (AC1e)', () => {
  it(`after ${AUTO_READ_ATTEMPTS} unreadable photos: Try again, Type the printed ID instead and Cancel; nothing is checked`, async () => {
    const photos = distinctPhotos(AUTO_READ_ATTEMPTS);
    await scanWithCard([['blurry'], [`ID NO: ${VALID.id}`], new Error('ocr failed')]);
    await unreadablePanel();
    expect(screen.getByText(CARD_UNREADABLE_MESSAGE)).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(AUTO_READ_ATTEMPTS);
    // One photo is kept for the typed fallback: the one that read the Vendor ID (scan-report-photo).
    expect(reportPhotoFilesControl.removed).toEqual([photos[0], photos[2]]);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Type the printed ID instead' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel / Scan again' })).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
  });

  it('when OCR itself fails on every photo, a distinct message says text recognition is not working', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await scanWithCard([new Error('ocr down'), new Error('ocr down'), new Error('ocr down')]);
    await unreadablePanel();
    expect(screen.getByText(CARD_OCR_FAILED_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByText(CARD_UNREADABLE_MESSAGE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Type the printed ID instead' })).toBeOnTheScreen();
    // Development builds log the last native error instead of hiding it.
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Card read failed'), expect.objectContaining({ message: 'ocr down' }));
    warn.mockRestore();
  });

  it('camera failures count as unreadable photos', async () => {
    for (let i = 0; i < AUTO_READ_ATTEMPTS; i += 1) {
      cameraControl.takePictureAsync.mockRejectedValueOnce(new Error('camera busy'));
    }
    await scanWithCard([]);
    await unreadablePanel();
    expect(textRecognitionModule.readCardPhoto).not.toHaveBeenCalled();
  });

  it('Try again repeats the automatic read and checks a readable card', async () => {
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    await unreadablePanel();
    textRecognitionControl.queueRead(VALID_CARD_LINES);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
  });

  it('Type the printed ID instead opens the typed step, which checks as before', async () => {
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    await unreadablePanel();
    await fireEvent.press(screen.getByRole('button', { name: 'Type the printed ID instead' }));
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    expect(screen.getByLabelText('Printed Vendor ID')).toHaveProp('value', '');
    expect(screen.queryByTestId('card-guide')).toBeNull();
    await enterPrintedId(VALID.id);
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual([VALID.id]);
    expect(fakeScans.__calls.verifyQrCards).toEqual([undefined]);
  });

  it('Cancel resumes QR scanning', async () => {
    await scanWithCard([['blurry'], ['blurry'], ['blurry']]);
    await unreadablePanel();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    expect(screen.queryByTestId('card-capture-step')).toBeNull();
    expect(screen.getByText('Fit the whole ID card inside the frame')).toBeOnTheScreen();
    // A new QR is accepted again and starts a new automatic read.
    textRecognitionControl.queueRead(VALID_CARD_LINES);
    await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: fakeQr(OTHER.id) });
    expect(await screen.findByText('Fake ID Card')).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(AUTO_READ_ATTEMPTS + 1);
  });

  it('where OCR is unsupported (web), the typed step opens at once and no photo is taken', async () => {
    textRecognitionControl.setSupported(false);
    await scanWithCard([]);
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    expect(screen.queryByTestId('card-capture-step')).toBeNull();
    expect(cameraControl.takePictureAsync).not.toHaveBeenCalled();
  });
});

describe('check problems after a card read', () => {
  it('an over-long OCR line is not sent; the rest is checked', async () => {
    const lines = [...VALID_CARD_LINES];
    lines[4] = 'X'.repeat(201); // association line
    await scanWithCard([lines]);
    // Four of five details read: the remaining photos are taken before the partial check.
    expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(AUTO_READ_ATTEMPTS);
    expect(fakeScans.__calls.verifyQrCards).toEqual([
      { vendorId: VALID.id, fullName: 'ALPHA TESTVENDOR', businessType: 'DRY GOODS', expiryDate: '2099-12-31' },
    ]);
  });

  it('invalid-argument after a card read shows the card message and Try again, not the typed-ID hint', async () => {
    fakeScans.__failNext(new ScanError('invalid-id'));
    await scanWithCard([VALID_CARD_LINES]);
    expect(await screen.findByTestId('scan-error')).toBeOnTheScreen();
    expect(screen.getByText(CARD_CHECK_INVALID_MESSAGE)).toBeOnTheScreen();
    expect(screen.queryByText('Enter an ID like CEB-VND-2026-0418.')).toBeNull();
    expect(await screen.findByText(CARD_CHECK_FAILED)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });
});

describe('card details that do not match the QR (AC3a)', () => {
  it("another vendor's name on the card gives Fake ID Card with the per-field comparison and the owner row", async () => {
    // Another vendor's name; the Valid Until line was not read.
    const lines = VALID_CARD_LINES.slice(0, -1);
    lines[3] = OTHER.fullName.toUpperCase();
    const r = await scanWithCard([lines]);
    // Four of five details read: the remaining photos are taken before the partial check.
    expect(await screen.findByText('Fake ID Card', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(AUTO_READ_ATTEMPTS);
    expect(screen.getByText('The details printed on the card do not match this QR code.')).toBeOnTheScreen();
    const list = within(screen.getByTestId('card-checks-compare'));
    expect(list.getByText('On the card')).toBeOnTheScreen();
    expect(screen.getByTestId('card-check-fullName')).toHaveProp('accessibilityLabel', `Name: Does not match, read as ${OTHER.fullName.toUpperCase()}`);
    expect(screen.getByTestId('card-check-vendorId')).toHaveProp('accessibilityLabel', `Vendor ID: Matches, read as ${VALID.id}`);
    expect(list.getAllByText('✗')).toHaveLength(1);
    expect(list.getAllByText('✓')).toHaveLength(3);
    expect(list.getAllByText('–')).toHaveLength(1);
    expect(screen.getByTestId('card-check-expiryDate')).toHaveProp('accessibilityLabel', 'Valid until: Not read');
    expect(screen.getByText('This QR code belongs to')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: `View account of ${VALID.fullName}` }));
    expect(r.getPathname()).toBe('/vendor/scan-1');
  });

  it('a different Vendor ID on the card also gives Fake ID Card', async () => {
    const lines = [...VALID_CARD_LINES];
    lines[2] = 'ID NO: CEB-VND-2026-0135';
    await scanWithCard([lines]);
    expect(await screen.findByText('Fake ID Card')).toBeOnTheScreen();
    expect(screen.getByText('The printed Vendor ID does not match this QR code.')).toBeOnTheScreen();
    expect(screen.getByTestId('mismatch-printed-id')).toHaveTextContent('CEB-VND-2026-0135');
  });
});

describe('card read progress (card-read-progress CRP1-CRP13, Amendment A CRP28-CRP30)', () => {
  const ID_ONLY = [`ID NO: ${VALID.id}`];
  const OTHER_ID = 'CEB-VND-2026-0135';
  /** ID, name and association; no business type line and no Valid Until. */
  const ID_NAME_ASSOC = ['CEBU CITY HALL — CITYPASS', `ID NO: ${VALID.id}`, VALID.fullName.toUpperCase(), VALID.associationName, 'Sample Issuer', 'Cebu City Mayor'];
  const ID_EXPIRY = [`ID NO: ${VALID.id}`, 'Valid Until: Dec 31, 2099'];

  const bar = () => screen.getByTestId('card-read-progress');
  const percent = () => (bar().props.accessibilityValue as { now: number }).now;
  const expectPercent = (p: number) => waitFor(() => expect(percent()).toBe(p), RETRIES_DONE);
  /** The floating bar shows `p`%, in its value and its visible label. */
  const expectFloat = (p: number) => {
    expect(percent()).toBe(p);
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent(`${p}%`, { exact: true });
  };
  const expectNoFloat = () => {
    expect(screen.queryByTestId('card-read-float')).toBeNull();
    expect(screen.queryByTestId('card-read-progress')).toBeNull();
  };
  /** The capture panel holds no progress: no bar, percentage or checklist rows (CRP29). */
  const expectPanelWithoutProgress = () => {
    const step = screen.getByTestId('card-capture-step');
    expect(within(step).queryByTestId('card-read-progress')).toBeNull();
    expect(within(step).queryByTestId('card-read-fields')).toBeNull();
    expect(within(step).queryByTestId(/^card-read-(field|percent|count|meaning)/)).toBeNull();
    expect(step).not.toHaveTextContent(/Not read yet|details read|\d+%/);
  };

  /**
   * Holds the camera's `n`-th photo from now (1-based) until the returned function is called, so a
   * test can look at the panel after photo `n - 1` was processed.
   */
  function holdPhoto(n: number) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const photo = { uri: PHOTO, width: 1200, height: 1600 };
    for (let i = 1; i < n; i += 1) cameraControl.takePictureAsync.mockImplementationOnce(async () => photo);
    cameraControl.takePictureAsync.mockImplementationOnce(async () => {
      await gate;
      return photo;
    });
    return async () => {
      await act(async () => release());
    };
  }
  /** Waits until photo `n` was requested (so photos before it were read and merged). */
  const photoTaken = (n: number) => waitFor(() => expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(n), RETRIES_DONE);

  // A failed test must not leave a held photo queued for the next one.
  beforeEach(() => {
    cameraControl.takePictureAsync.mockReset();
    cameraControl.takePictureAsync.mockImplementation(async () => ({ uri: PHOTO, width: 1200, height: 1600 }));
  });

  /** Every host element with a live region inside `node`. */
  function liveRegions(node: ReturnType<typeof screen.getByTestId>) {
    const found: ReturnType<typeof screen.getByTestId>[] = [];
    const walk = (n: ReturnType<typeof screen.getByTestId>) => {
      if (n.props.accessibilityLiveRegion) found.push(n);
      for (const child of n.children) if (typeof child !== 'string') walk(child as ReturnType<typeof screen.getByTestId>);
    };
    walk(node);
    return found;
  }

  it('CRP1, CRP28: reading opens the floating bar at 0% inside the Viewfinder, at the card guide; not in the panel', async () => {
    const release = holdPhoto(1);
    await scanWithCard([]);
    const float = screen.getByTestId('card-read-float');
    expect(within(screen.getByTestId('viewfinder')).getByTestId('card-read-float')).toBe(float);
    expect(within(screen.getByTestId('card-guide')).getByTestId('card-read-float')).toBe(float);
    // Bottom of the card guide, inset from its edges (the guide's centre stays clear).
    expect(screen.getByTestId('card-guide-progress')).toHaveStyle({ position: 'absolute', left: 12, right: 12, bottom: 12 });
    expect(screen.getByTestId('card-guide-progress')).not.toHaveStyle({ top: expect.anything() });
    expect(float).toHaveProp('pointerEvents', 'none');
    expect(screen.getByTestId('card-guide-progress')).toHaveProp('pointerEvents', 'none');
    expectFloat(0);
    expect(screen.getAllByRole('progressbar', { name: 'Card details read' })).toHaveLength(1);
    expect(within(screen.getByTestId('card-capture-step')).queryByTestId('card-read-float')).toBeNull();
    expectPanelWithoutProgress();
    await release();
    await unreadablePanel();
  });

  it('CRP2: a photo with only the Vendor ID shows 20% on the floating bar', async () => {
    const release = holdPhoto(2);
    await scanWithCard([ID_ONLY]);
    await photoTaken(2);
    expectFloat(20);
    expect(bar()).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 20, text: '1 of 5 details read' });
    expectPanelWithoutProgress();
    await release();
    await unreadablePanel();
  });

  it('CRP3, CRP10: details from photos of the same card add up and never go back; a partial reading is checked after the last photo', async () => {
    const release = holdPhoto(3);
    const verify = fakeScans.__hold();
    await scanWithCard([ID_NAME_ASSOC, ID_EXPIRY, ID_ONLY]);
    await photoTaken(3);
    expectFloat(80);
    await release();
    // Photo 3 (ID only) changes nothing; the attempts are used up, so the partial reading is checked.
    expect(await screen.findByText(CARD_CHECKING_TITLE, {}, RETRIES_DONE)).toBeOnTheScreen();
    expectFloat(80);
    expect(bar()).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 80, text: '4 of 5 details read' });
    expect(fakeScans.__calls.verifyQrCards).toEqual([
      { vendorId: VALID.id, fullName: 'ALPHA TESTVENDOR', associationName: VALID.associationName, expiryDate: '2099-12-31' },
    ]);
    verify.release();
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
    expect(screen.getByTestId('card-check-businessType')).toHaveProp('accessibilityLabel', 'Business type: Not read');
  });

  it('CRP5, CRP8, CRP9, CRP30: the payload is what was read; all five read checks at once, the bar frozen at 100%', async () => {
    const verify = fakeScans.__hold();
    await scanWithCard([VALID_CARD_LINES.slice(0, -1), ID_EXPIRY]);
    expect(await screen.findByText(CARD_CHECKING_TITLE, {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(CARD_CHECKING_TITLE).toBe('Checking with records…');
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(2);
    expect(fakeScans.__calls.verifyQr).toHaveLength(1);
    expect(fakeScans.__calls.verifyQrCards).toEqual([
      {
        vendorId: VALID.id,
        fullName: 'ALPHA TESTVENDOR',
        associationName: VALID.associationName,
        businessType: 'DRY GOODS',
        expiryDate: '2099-12-31',
      },
    ]);
    const step = screen.getByTestId('card-capture-step');
    expectFloat(100);
    expect(bar()).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 100, text: '5 of 5 details read' });
    expect(within(screen.getByTestId('viewfinder')).getByTestId('card-read-float')).toBeOnTheScreen();
    expectPanelWithoutProgress();
    expect(screen.getByTestId('card-reading-spinner')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel / Scan again' })).toBeDisabled();
    expect(screen.queryByText(CARD_READING_TITLE)).toBeNull();
    // "Read" is not "matches": no match words or the match glyph on the panel.
    expect(step).not.toHaveTextContent(/Matches|Valid\b(?! until)|Verified|✓/);
    expect(bar()).toHaveProp('accessibilityLabel', 'Card details read');
    verify.release();
    expect(await screen.findByText('Valid & Registered ID')).toBeOnTheScreen();
  });

  it('CRP8: the check is sent on the photo that completes the reading (third photo)', async () => {
    await scanWithCard([['blurry'], ['blurry'], VALID_CARD_LINES]);
    expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(3);
    expect(fakeScans.__calls.verifyQr).toHaveLength(1);
  });

  it('CRP6: photos without a Vendor ID add nothing; without a name for the ID nothing is checked', async () => {
    const release = holdPhoto(2);
    await scanWithCard([VALID_CARD_LINES.filter((l) => !l.startsWith('ID NO')), ID_ONLY, []]);
    await photoTaken(2);
    expectFloat(0);
    await release();
    await expectPercent(20);
    await unreadablePanel();
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    expectNoFloat();
  });

  it('CRP7: a different Vendor ID restarts the reading with a notice; only its details are sent', async () => {
    const release = holdPhoto(3);
    await scanWithCard([ID_NAME_ASSOC, [`ID NO: ${OTHER_ID}`], [`ID NO: ${OTHER_ID}`, 'BETA TESTNAME', 'Sample Issuer', 'Cebu City Mayor']]);
    await photoTaken(3);
    expectFloat(20);
    expect(screen.getByTestId('card-capture-message')).toHaveTextContent(CARD_RESTART_NOTICE);
    await release();
    expect(await screen.findByText('Fake ID Card', {}, RETRIES_DONE)).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQrCards).toEqual([{ vendorId: OTHER_ID, fullName: 'BETA TESTNAME' }]);
  });

  it('CRP11, CRP30: an unreadable card hides the floating bar; the panel says why', async () => {
    await scanWithCard([['blurry'], ID_ONLY, new Error('ocr failed')]);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await unreadablePanel();
    warn.mockRestore();
    expect(screen.getByText(CARD_UNREADABLE_MESSAGE)).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toHaveLength(0);
    expectNoFloat();
    expectPanelWithoutProgress();
    // The card guide stays (the inspector can try again with the card in frame).
    expect(screen.getByTestId('card-guide')).toBeOnTheScreen();
  });

  it('CRP16, CRP32: only the title (and the restart notice) is a live region; never the floating bar', async () => {
    const release = holdPhoto(3);
    await scanWithCard([ID_NAME_ASSOC, [`ID NO: ${OTHER_ID}`], []]);
    await photoTaken(3);
    const step = screen.getByTestId('card-capture-step');
    const regions = liveRegions(step);
    expect(regions.map((r) => r.props.testID)).toEqual(['card-capture-title', 'card-capture-message']);
    expect(regions[0]).toHaveTextContent(CARD_READING_TITLE);
    expect(regions[1]).toHaveTextContent(CARD_RESTART_NOTICE);
    for (const region of regions) {
      expect(region).not.toContainElement(bar());
      expect(region).not.toHaveTextContent(/details read|%/);
    }
    expect(liveRegions(screen.getByTestId('card-read-float'))).toEqual([]);
    await release();
    await unreadablePanel();
    // Without a notice only the title is live.
    expect(liveRegions(screen.getByTestId('card-capture-step')).map((r) => r.props.testID)).toEqual(['card-capture-title']);
    expect(screen.getByTestId('card-capture-title')).toHaveTextContent(CARD_UNREADABLE_TITLE);
  });

  describe('CRP13 reset', () => {
    it('(a) Try again starts again from 0%', async () => {
      await scanWithCard([ID_ONLY, [], []]);
      await unreadablePanel();
      expectNoFloat();
      const release = holdPhoto(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      expectFloat(0);
      await release();
      await unreadablePanel();
    });

    it('(b) Cancel / Scan again removes the panel and the bar; the next scan opens at 0%', async () => {
      await scanWithCard([ID_ONLY, [], []]);
      await unreadablePanel();
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
      expectNoFloat();
      const release = holdPhoto(1);
      await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: fakeQr(OTHER.id) });
      expectFloat(0);
      await release();
      await unreadablePanel();
    });

    it('(c) Type the printed ID instead removes the panel and opens the typed step, with no bar (CRP30)', async () => {
      await scanWithCard([ID_ONLY, [], []]);
      await unreadablePanel();
      await fireEvent.press(screen.getByRole('button', { name: 'Type the printed ID instead' }));
      expectNoFloat();
      expect(screen.queryByTestId('card-guide')).toBeNull();
      expect(screen.queryByTestId('card-capture-step')).toBeNull();
      expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    });

    it('(d) a run cancelled during the retry wait never changes the next run', async () => {
      // The old run reads the ID on photo 1, then waits; it is cancelled during the wait.
      await scanWithCard([ID_ONLY]);
      await expectPercent(20);
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
      const release = holdPhoto(1);
      textRecognitionControl.queueRead(ID_ONLY);
      await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: fakeQr(OTHER.id) });
      expectFloat(0);
      // Past the old run's wait: it stopped, took no photo and set no progress.
      const cancelledAt = Date.now();
      await waitFor(() => expect(Date.now() - cancelledAt).toBeGreaterThan(AUTO_READ_RETRY_MS + 200), { timeout: 2000 });
      expectFloat(0);
      expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(2);
      await release();
      await expectPercent(20);
      await unreadablePanel();
      expect(cameraControl.takePictureAsync).toHaveBeenCalledTimes(1 + AUTO_READ_ATTEMPTS);
      // Real timers: the old run's wait plus a full new run (three photos, 0.8 s apart).
    }, 10_000);

    it('(e) a failed check hides the bar; Try again shows it again from 0% (CRP30)', async () => {
      fakeScans.__failNext(new ScanError('invalid-id'));
      await scanWithCard([VALID_CARD_LINES]);
      expect(await screen.findByText(CARD_CHECK_FAILED)).toBeOnTheScreen();
      expectNoFloat();
      const release = holdPhoto(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      expectFloat(0);
      textRecognitionControl.queueRead(VALID_CARD_LINES);
      await release();
      expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
    });
  });

  it('CRP30: no bar while idle (no QR pending), before or after a read', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('camera'), 'cameraReady');
    expectNoFloat();
    textRecognitionControl.queueRead(VALID_CARD_LINES);
    await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: fakeQr(VALID.id) });
    expect(await screen.findByText('Valid & Registered ID', {}, RETRIES_DONE)).toBeOnTheScreen();
    expectNoFloat();
  });

  it('CRP29: the panel keeps its title, message, notice and buttons, with no progress inside', async () => {
    const release = holdPhoto(2);
    await scanWithCard([ID_ONLY]);
    await photoTaken(2);
    const step = within(screen.getByTestId('card-capture-step'));
    expect(step.getByTestId('card-capture-title')).toHaveTextContent(CARD_READING_TITLE);
    expect(step.getByTestId('card-capture-message')).toHaveTextContent(CARD_READING_MESSAGE);
    expect(step.getByTestId('card-reading-spinner')).toBeOnTheScreen();
    expect(step.getByRole('button', { name: 'Cancel / Scan again' })).toBeEnabled();
    expect(step.queryByRole('button', { name: 'Try again' })).toBeNull();
    expectPanelWithoutProgress();
    await release();
    await unreadablePanel();
    expect(step.getByTestId('card-capture-title')).toHaveTextContent(CARD_UNREADABLE_TITLE);
    expect(step.getByTestId('card-capture-message')).toHaveTextContent(CARD_UNREADABLE_MESSAGE);
    expect(step.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(step.getByRole('button', { name: 'Type the printed ID instead' })).toBeOnTheScreen();
    expect(step.getByRole('button', { name: 'Cancel / Scan again' })).toBeEnabled();
    expectPanelWithoutProgress();
  });

  it('CRP18, CRP30: where OCR is unsupported (web), there is no floating bar and no photo', async () => {
    textRecognitionControl.setSupported(false);
    await scanWithCard([]);
    expect(screen.getByText(PRINTED_ID_TITLE)).toBeOnTheScreen();
    expectNoFloat();
    expect(cameraControl.takePictureAsync).not.toHaveBeenCalled();
  });
});
