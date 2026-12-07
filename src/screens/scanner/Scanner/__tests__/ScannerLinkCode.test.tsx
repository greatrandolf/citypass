/** qr-public-page AC1/AC2: a card whose QR is a link to the public page is checked exactly like a plain one. */
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { PRINTED_ID_TITLE } from '@/screens/scanner/Scanner/PrintedIdCard';
import { authService, scanService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import {
  activationLink,
  fakeQr,
  FAKE_VENDORS,
  TEST_INSPECTOR,
  type FakeAuthService,
  type FakeScanService,
} from '../../../../../jest/fakes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { textRecognitionControl } from '../../../../../jest/fakes/text-recognition';
import { enterPrintedId, scanQr } from '../../../../../jest/scan-flow';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const VENDOR = FAKE_VENDORS[0];
const TOKEN = fakeQr(VENDOR.id);
const link = (token: string) => `https://any-host.example.test/v#${token}`;

/** The plain code is the reference; both link hosts must behave the same. */
const CODES = [
  ['plain code', TOKEN],
  ['link code', link(TOKEN)],
  ['link code on another host', `http://192.168.1.20:8081/v#${TOKEN}`],
] as const;

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  cameraControl.reset();
  textRecognitionControl.reset();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});
afterAll(() => textRecognitionControl.reset());

const openScanner = () => renderRouter(appRoutes(), { initialUrl: '/' });

const cardLines = (name: string) => [
  'CEBU CITY HALL — CITYPASS',
  `ID NO: ${VENDOR.id}`,
  name.toUpperCase(),
  VENDOR.associationName,
  VENDOR.businessType.toUpperCase(),
  'Sample Issuer',
  'Cebu City Mayor',
];

describe('link codes', () => {
  it.each(CODES)('%s: the card is read, and the token and its printed details are sent', async (_label, qr) => {
    textRecognitionControl.setSupported(true);
    for (let i = 0; i < 3; i += 1) textRecognitionControl.queueRead(cardLines(VENDOR.fullName));
    const r = await openScanner();
    await fireEvent(await screen.findByTestId('camera'), 'cameraReady');
    await scanQr(qr);
    expect(await screen.findByText('Valid & Registered ID', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/result/scan-1');
    expect(fakeScans.__calls.verifyQr).toEqual([TOKEN]);
    expect(fakeScans.__calls.verifyQrCards).toEqual([
      expect.objectContaining({
        vendorId: VENDOR.id,
        fullName: VENDOR.fullName.toUpperCase(),
        associationName: VENDOR.associationName,
        businessType: VENDOR.businessType.toUpperCase(),
      }),
    ]);
  });

  it.each(CODES)('%s on a card printed with another Vendor ID is still caught as fake', async (_label, qr) => {
    await openScanner();
    await scanQr(qr);
    await enterPrintedId('CEB-VND-2026-0777');
    expect(await screen.findByText('Fake ID Card')).toBeOnTheScreen();
    expect(fakeScans.__calls.verifyQr).toEqual([TOKEN]);
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual(['CEB-VND-2026-0777']);
  });

  it('the plain and link forms of one token count as the same code (3 s repeat window)', async () => {
    await openScanner();
    await scanQr(TOKEN);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel / Scan again' }));
    await scanQr(link(TOKEN));
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
  });

  it.each([
    ['another website', 'https://example.test/menu#lunch'],
    ['an activation link', activationLink('a'.repeat(43))],
    ['a link with a broken token', 'https://example.test/v#CP1.only-two'],
  ])('%s is sent unchanged and recorded as tampered', async (_label, text) => {
    await openScanner();
    await scanQr(text);
    expect(await screen.findByText('Fake ID')).toBeOnTheScreen();
    expect(screen.queryByText(PRINTED_ID_TITLE)).toBeNull();
    expect(fakeScans.__calls.verifyQr).toEqual([text]);
    expect(fakeScans.__calls.verifyQrPrintedIds).toEqual([undefined]);
  });
});
