import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { resetReportOutboxSession } from '@/hooks/use-report-outbox';
import { authService, scanService } from '@/services';
import { REPORT_OUTBOX_MAX_AGE_MS } from '@/utils/report-outbox';

import { appRoutes } from '../../../../../jest/app-routes';
import { captureAppState, emitAppState } from '../../../../../jest/app-state';
import { reportOutboxFilesControl } from '../../../../../jest/fakes/report-outbox-files';
import { seedReportItem } from '../../../../../jest/report-outbox-probe';
import { REPORT_OUTBOX_TEXT } from '../ReportOutboxBanner';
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

describe('Pending CI in Results (ci-pending-status AC15)', () => {
  it('the pending row says Pending CI in warning; the verified row stays Active Pass', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    fakeScans.__setLocationVerified(VALID.id, false);
    await scanAndReturn(r, fakeQr(VALID.id));
    // The scanner ignores the same QR for 3 s: another code in between lets the next scan through.
    await scanAndReturn(r, TAMPERED_QR);
    fakeScans.__setLocationVerified(VALID.id, true);
    await scanAndReturn(r, fakeQr(VALID.id));
    await fireEvent.press(screen.getByTestId('tab-results'));
    const pending = await screen.findByTestId('history-scan-1');
    const verified = screen.getByTestId('history-scan-3');
    expect(within(pending).getByText('Pending CI')).toHaveStyle({ color: Colors.light.warning });
    expect(within(pending).queryByText('Active Pass')).toBeNull();
    expect(pending).toHaveAccessibleName(new RegExp(`^${VALID.fullName}, Pending CI, ${VALID.id}, \\d{1,2}:\\d{2} (AM|PM)$`));
    expect(within(verified).getByText('Active Pass')).toHaveStyle({ color: Colors.light.success });
    expect(verified).toHaveAccessibleName(new RegExp(`^${VALID.fullName}, Active Pass, ${VALID.id}, \\d{1,2}:\\d{2} (AM|PM)$`));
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

/** inspector-reports-log D10 / AC21: reports not sent yet, expiry and rejection notices on the Results tab. */
describe('report outbox banner (inspector-reports-log)', () => {
  beforeEach(() => {
    resetReportOutboxSession();
    captureAppState();
  });
  afterEach(() => jest.restoreAllMocks());

  it('nothing queued: no banner', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    await screen.findByTestId('history-empty');
    expect(screen.queryByTestId('report-outbox-banner')).toBeNull();
  });

  it('"2 reports not sent yet" with Send now, which sends them and removes the banner', async () => {
    await scanService.verifyQr(TAMPERED_QR);
    await scanService.verifyQr(TAMPERED_QR);
    seedReportItem({ scanId: 'scan-1' });
    seedReportItem({ scanId: 'scan-2', note: null, location: null }, null);
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    const pending = within(await screen.findByTestId('report-outbox-pending'));
    expect(pending.getByText('2 reports not sent yet')).toBeOnTheScreen();
    expect(pending.getByText(REPORT_OUTBOX_TEXT.pendingHint)).toBeOnTheScreen();
    const send = pending.getByRole('button', { name: 'Send now' });
    expect(StyleSheet.flatten(send.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(send);
    await waitFor(() => expect(screen.queryByTestId('report-outbox-banner')).toBeNull());
    expect(fakeScans.__calls.recordAction).toEqual([
      ['scan-1', 'reported'],
      ['scan-2', 'reported'],
    ]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('a report whose photo was refused is not resent by Send now; the banner offers Send without photo', async () => {
    seedReportItem({ lastOutcome: 'fixable', lastError: 'photo-rejected' });
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    const pending = within(await screen.findByTestId('report-outbox-pending'));
    expect(pending.getByText('1 report not sent yet')).toBeOnTheScreen();
    expect(pending.getByText(REPORT_OUTBOX_TEXT.photoHint)).toBeOnTheScreen();
    expect(pending.queryByRole('button', { name: 'Send now' })).toBeNull();
  });

  // Fix cycle 1, defect 2: after a restart (or a new sign-in) the session history is empty, so the
  // result screen that offered "Send without photo" cannot be opened. The banner lists each item.
  it('after a restart, each queued report is listed with its own action (Send without photo / Send now)', async () => {
    await scanService.verifyQr(TAMPERED_QR);
    await scanService.verifyQr(TAMPERED_QR);
    seedReportItem({ scanId: 'scan-1', label: 'Fake ID · CEB-VND-2026-0418', lastOutcome: 'fixable', lastError: 'photo-rejected' });
    seedReportItem({ scanId: 'scan-2', label: 'Unregistered ID', createdAt: new Date(Date.now() - 30_000).toISOString() }, null);
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    // A fresh app start: no checks in this session's history.
    expect(await screen.findByTestId('history-empty')).toBeOnTheScreen();
    const pending = within(await screen.findByTestId('report-outbox-pending'));
    expect(pending.getByText('2 reports not sent yet')).toBeOnTheScreen();

    const fixable = within(screen.getByTestId('report-outbox-item-scan-1'));
    expect(fixable.getByText('Fake ID · CEB-VND-2026-0418')).toBeOnTheScreen();
    const withoutPhoto = fixable.getByRole('button', { name: 'Send without photo: Fake ID · CEB-VND-2026-0418' });
    expect(StyleSheet.flatten(withoutPhoto.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(fixable.queryByRole('button', { name: /^Send now/ })).toBeNull();
    await fireEvent.press(withoutPhoto);
    await waitFor(() => expect(screen.queryByTestId('report-outbox-item-scan-1')).toBeNull());
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
    // Sent without the photo (note and location kept); the photo file is gone.
    expect(fakeScans.__calls.recordActionOptions[0]).toEqual({ note: 'Seen at stall 4', location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 } });

    const waiting = within(screen.getByTestId('report-outbox-item-scan-2'));
    await fireEvent.press(waiting.getByRole('button', { name: 'Send now: Unregistered ID' }));
    await waitFor(() => expect(screen.queryByTestId('report-outbox-banner')).toBeNull());
    expect(fakeScans.__calls.recordAction).toEqual([
      ['scan-1', 'reported'],
      ['scan-2', 'reported'],
    ]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('expired items: deleted with a one-time notice that can be dismissed', async () => {
    seedReportItem({ scanId: 'old1', createdAt: new Date(Date.now() - REPORT_OUTBOX_MAX_AGE_MS - 1000).toISOString() });
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    const notice = await screen.findByTestId('report-outbox-notice');
    expect(within(notice).getByText('1 unsent report older than 24 hours was deleted.')).toBeOnTheScreen();
    expect(reportOutboxFilesControl.names()).toEqual([]);
    await fireEvent.press(within(notice).getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByTestId('report-outbox-notice')).toBeNull();
  });

  it('a final rejection on Send now shows a notice with the reason', async () => {
    seedReportItem({ scanId: 'gone1', label: 'Fake ID' });
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Send now' }));
    const rejected = await screen.findByTestId('report-outbox-rejected-gone1');
    expect(within(rejected).getByRole('alert')).toHaveTextContent(
      'The report for Fake ID could not be sent and was deleted. This scan is no longer on record.',
    );
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('on foreground the queued reports are resent', async () => {
    await scanService.verifyQr(TAMPERED_QR);
    seedReportItem();
    await renderRouter(appRoutes(), { initialUrl: '/results' });
    await screen.findByTestId('report-outbox-pending');
    await emitAppState('active');
    await waitFor(() => expect(screen.queryByTestId('report-outbox-banner')).toBeNull());
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
  });
});
