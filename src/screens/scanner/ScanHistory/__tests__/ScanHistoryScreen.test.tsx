import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, scanService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { scanCard } from '../../../../../jest/scan-flow';
import {
  fakeQr,
  FAKE_VENDORS,
  TAMPERED_QR,
  TEST_INSPECTOR,
  TEST_PASSWORD,
  type FakeAuthService,
  type FakeScanService,
} from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const [VALID, EXPIRED] = FAKE_VENDORS;

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});

/** Runs a scan from the Scanner tab and comes back to it. */
async function scanAndReturn(r: Awaited<ReturnType<typeof renderRouter>>, token: string) {
  await scanCard(token);
  await waitFor(() => expect(r.getPathname()).toMatch(/^\/result\//));
  await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
  await waitFor(() => expect(r.getPathname()).toBe('/'));
}

describe('Results tab (AC9)', () => {
  it('empty state', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    const empty = within(await screen.findByTestId('history-empty'));
    expect(empty.getByText('No scans yet')).toBeOnTheScreen();
    expect(empty.getByText('Scanned and checked IDs appear here until you sign out.')).toBeOnTheScreen();
  });

  it("lists this session's checks newest first and opens them", async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    await scanAndReturn(r, fakeQr(VALID.id));
    await scanAndReturn(r, fakeQr(EXPIRED.id));
    await scanAndReturn(r, TAMPERED_QR);
    await fireEvent.press(screen.getByTestId('tab-results'));
    await screen.findByTestId('history-scan-1');
    const rows = screen.getAllByTestId(/^history-scan-/);
    expect(rows.map((row) => row.props.testID)).toEqual(['history-scan-3', 'history-scan-2', 'history-scan-1']);
    expect(within(rows[0]).getByText('Fake QR Code')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('Fake ID')).toBeOnTheScreen();
    expect(within(rows[1]).getByText(EXPIRED.fullName)).toBeOnTheScreen();
    expect(within(rows[1]).getByText('Expired')).toBeOnTheScreen();
    expect(within(rows[1]).getByText(EXPIRED.id)).toBeOnTheScreen();
    expect(within(rows[2]).getByText('Active Pass')).toBeOnTheScreen();
    expect(rows[2]).toHaveAccessibleName(new RegExp(`^${VALID.fullName}, Active Pass, ${VALID.id}, \\d{1,2}:\\d{2} (AM|PM)$`));

    await fireEvent.press(rows[1]);
    expect(await screen.findByText('Accreditation Expired')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/result/scan-2');
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Results' }));
    await waitFor(() => expect(r.getPathname()).toBe('/results'));
  });

  it('Scan Next ID from a result opened in Results goes to the Scanner tab', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    await scanAndReturn(r, fakeQr(VALID.id));
    await fireEvent.press(screen.getByTestId('tab-results'));
    await fireEvent.press(await screen.findByTestId('history-scan-1'));
    await waitFor(() => expect(r.getPathname()).toBe('/result/scan-1'));
    await fireEvent.press(screen.getByRole('button', { name: 'Scan Next ID' }));
    await waitFor(() => expect(r.getPathname()).toBe('/'));
    expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  });

  it('sign out clears the history; the next sign-in starts empty', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    await scanAndReturn(r, fakeQr(VALID.id));
    await fireEvent.press(screen.getByTestId('tab-account'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
    expect(fakeAuth.__persisted()).toBeNull();

    await fireEvent.changeText(await screen.findByLabelText('Email'), TEST_INSPECTOR.email);
    await fireEvent.changeText(screen.getByLabelText('Password'), TEST_PASSWORD);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByTestId('viewfinder');
    await fireEvent.press(screen.getByTestId('tab-results'));
    expect(await screen.findByText('No scans yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('history-scan-1')).toBeNull();
  });
});

describe('Account tab (AC9)', () => {
  it('shows the name, email and role badge', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/account' });
    const card = within(await screen.findByTestId('account-card'));
    expect(card.getByText(TEST_INSPECTOR.name)).toBeOnTheScreen();
    expect(card.getByText(TEST_INSPECTOR.email)).toBeOnTheScreen();
    expect(card.getByLabelText('Role: Inspector')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeOnTheScreen();
  });

  it('shows both badges for an account with both claims', async () => {
    fakeAuth.__signInAs({ ...TEST_INSPECTOR, roles: ['inspector', 'officer'] });
    await renderRouter(appRoutes(), { initialUrl: '/account' });
    expect(await screen.findByLabelText('Role: Inspector')).toBeOnTheScreen();
    expect(screen.getByLabelText('Role: Officer')).toBeOnTheScreen();
  });
});
