/** Vendor profile of a QR owner (printed-id-match AC4). Synthetic data only. */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { Colors } from '@/constants/theme';
import { authService, scanService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { fakeQr, FAKE_VENDORS, TEST_INSPECTOR, type FakeAuthService, type FakeScanService } from '../../../../../jest/fakes';
import { scanCard } from '../../../../../jest/scan-flow';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const [VALID, EXPIRED, REVOKED] = FAKE_VENDORS;
const PRINTED = 'CEB-VND-2026-0135';

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});

/** Scans `vendor`'s QR with a different printed ID and opens the owner's profile. */
async function openProfile(vendor: (typeof FAKE_VENDORS)[number]) {
  const r = await renderRouter(appRoutes(), { initialUrl: '/' });
  await scanCard(fakeQr(vendor.id), PRINTED);
  await fireEvent.press(await screen.findByRole('button', { name: `View account of ${vendor.fullName}` }));
  await waitFor(() => expect(r.getPathname()).toBe('/vendor/scan-1'));
  await screen.findByTestId('vendor-profile');
  return r;
}

describe('Vendor profile', () => {
  it('shows the photo, name, vendor ID, association, business type, expiry and a Valid badge', async () => {
    await openProfile(VALID);
    expect(screen.getByText('Vendor Profile')).toBeOnTheScreen();
    const card = within(screen.getByTestId('vendor-profile'));
    expect(card.getByRole('header', { name: VALID.fullName })).toBeOnTheScreen();
    expect(card.getByText(VALID.id)).toBeOnTheScreen();
    expect(card.getByText(VALID.associationName)).toBeOnTheScreen();
    expect(card.getByText(VALID.businessType)).toBeOnTheScreen();
    expect(card.getByText('Valid Until')).toBeOnTheScreen();
    expect(card.getByText('Dec 31, 2099')).toBeOnTheScreen();
    expect(card.getByLabelText('Pass status: Valid')).toHaveStyle({ backgroundColor: Colors.light.successContainer });
    // The photo loads from the Storage path (initials until then).
    expect(card.getByLabelText(`${VALID.fullName} (no photo)`)).toBeOnTheScreen();
    expect(await card.findByTestId('profile-photo-image')).toHaveProp('source', [{ uri: `https://example.test/${VALID.photoPath}` }]);
  });

  it('never shows birth date, address or contact details', async () => {
    await openProfile(VALID);
    for (const text of [/birth/i, /address/i, /contact/i, /emergency/i, /phone/i]) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it.each([
    ['expired', EXPIRED, 'Expired', 'Expired On', Colors.light.warningContainer],
    ['revoked', REVOKED, 'Revoked', 'Valid Until', Colors.light.errorContainer],
  ] as const)('%s owner: badge and expiry label', async (_name, vendor, label, expiryLabel, color) => {
    await openProfile(vendor);
    expect(screen.getByLabelText(`Pass status: ${label}`)).toHaveStyle({ backgroundColor: color });
    expect(screen.getByText(expiryLabel)).toBeOnTheScreen();
  });

  it('an unknown scanId (e.g. after a reload) shows the empty state with a way back to Scanner', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendor/scan-404' });
    expect(await screen.findByText('This scan is no longer available.')).toBeOnTheScreen();
    expect(screen.queryByTestId('vendor-profile')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Scanner' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
  });

  it('is behind the auth guard', async () => {
    fakeAuth.__reset();
    const r = await renderRouter(appRoutes(), { initialUrl: '/vendor/scan-1' });
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
  });
});
