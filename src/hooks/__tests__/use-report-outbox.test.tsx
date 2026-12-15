/**
 * inspector-reports-log AC21, AC23 (D10): the report outbox provider over the in-memory outbox
 * folder and the scan fake. Synthetic data only. Remounting the provider over the same fake files
 * is a simulated app restart.
 */
import { act, render, waitFor } from '@testing-library/react-native';

import { resetReportOutboxSession } from '@/hooks/use-report-outbox';
import { authService, ScanError, scanService } from '@/services';
import { REPORT_OUTBOX_MAX_AGE_MS } from '@/utils/report-outbox';

import { captureAppState, emitAppState } from '../../../jest/app-state';
import { reportOutboxFilesControl } from '../../../jest/fakes/report-outbox-files';
import { TAMPERED_QR, TEST_CI, TEST_INSPECTOR, TEST_SWEEPER, type FakeAuthService, type FakeScanService } from '../../../jest/fakes';
import { AppProviders } from '../../../jest/providers';
import { OutboxProbe, outboxApi as api, mountOutbox as mount, seedReportItem as seedItem } from '../../../jest/report-outbox-probe';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;

beforeEach(async () => {
  fakeAuth.__reset();
  fakeScans.__reset();
  resetReportOutboxSession();
  captureAppState();
  fakeAuth.__signInAs(TEST_INSPECTOR);
  // scan-1 exists on the fake "server" (a tampered QR check).
  await scanService.verifyQr(TAMPERED_QR);
  fakeScans.__calls.verifyQr.length = 0;
});
afterEach(() => jest.restoreAllMocks());

it('without a provider the outbox is inert (the caller sends directly)', async () => {
  await render(
    <AppProviders>
      <OutboxProbe />
    </AppProviders>,
  );
  expect(api().available).toBe(false);
  await expect(api().send('scan-1')).rejects.toThrow();
});

describe('load (AC21 expiry, other user)', () => {
  it('deletes items older than 24 h with a one-time notice, purges another user’s items, keeps the rest', async () => {
    seedItem({ scanId: 'fresh1' });
    seedItem({ scanId: 'old1', createdAt: new Date(Date.now() - REPORT_OUTBOX_MAX_AGE_MS - 1000).toISOString() });
    seedItem({ scanId: 'other1', ownerUid: 'someone-else' });
    await mount();
    expect(api().items.map((i) => i.scanId)).toEqual(['fresh1']);
    expect(api().notice).toBe('1 unsent report older than 24 hours was deleted.');
    expect(reportOutboxFilesControl.names()).toEqual(['fresh1.jpg', 'fresh1.json']);
    expect(reportOutboxFilesControl.removed.sort()).toEqual(['old1.jpg', 'old1.json', 'other1.jpg', 'other1.json']);

  });

  it('signed out: items stay on disk and none are shown', async () => {
    seedItem();
    fakeAuth.__reset();
    await mount();
    expect(api().items).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual(['scan-1.jpg', 'scan-1.json']);
  });
});

describe('send outcomes (AC21)', () => {
  it('foreground resend: sent once with the kept photo, note and location; item and photo deleted', async () => {
    seedItem();
    await mount();
    await emitAppState('active');
    await waitFor(() => expect(api().items).toEqual([]));
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
    expect(fakeScans.__calls.recordActionOptions).toEqual([
      { photoBase64: '/9j/seed', note: 'Seen at stall 4', location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 } },
    ]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
    // Another foreground event sends nothing more.
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toHaveLength(1);
  });

  it('a user who cannot scan never resends on foreground', async () => {
    fakeAuth.__signInAs(TEST_SWEEPER);
    seedItem({ ownerUid: TEST_SWEEPER.id });
    await mount();
    expect(api().items).toHaveLength(1);
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });

  it('ci-location-role AC34: a CI-only session (no inspector) does not send', async () => {
    fakeAuth.__signInAs(TEST_CI);
    seedItem({ ownerUid: TEST_CI.id });
    await mount();
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });

  it('a lost response (already-recorded on a resend) counts as sent', async () => {
    seedItem();
    fakeScans.__markRecorded('scan-1');
    await mount();
    const result = await act(() => api().send('scan-1'));
    expect(result.outcome).toBe('accepted');
    expect(api().items).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('network: kept with one more attempt; double Send now sends once', async () => {
    seedItem();
    await mount();
    fakeScans.__failNext(new ScanError('network'));
    const hold = fakeScans.__hold();
    let both: Promise<unknown> = Promise.resolve();
    await act(async () => {
      both = Promise.all([api().send('scan-1'), api().send('scan-1')]);
    });
    expect(api().sending.has('scan-1')).toBe(true);
    await act(async () => {
      hold.release();
      await both;
    });
    expect(fakeScans.__calls.recordAction).toHaveLength(1);
    expect(api().items[0]).toMatchObject({ attempts: 2, lastOutcome: 'retry', lastError: 'network' });
    expect(reportOutboxFilesControl.meta('scan-1')).toMatchObject({ attempts: 2 });
    expect(api().results['scan-1']).toMatchObject({ outcome: 'retry' });
  });

  it('photo-rejected: kept as fixable and skipped by the foreground resend; Send without photo drops the photo first', async () => {
    seedItem();
    await mount();
    fakeScans.__failNext(new ScanError('photo-rejected'));
    await act(() => api().send('scan-1'));
    expect(api().items[0]).toMatchObject({ lastOutcome: 'fixable', lastError: 'photo-rejected' });
    await emitAppState('active');
    expect(fakeScans.__calls.recordAction).toHaveLength(1);
    const result = await act(() => api().send('scan-1', { withoutPhoto: true }));
    expect(result.outcome).toBe('accepted');
    expect(fakeScans.__calls.recordActionOptions[1]).toEqual({ note: 'Seen at stall 4', location: { lat: 10.29361, lng: 123.90245, accuracyM: 12 } });
    expect(reportOutboxFilesControl.removed).toContain('scan-1.jpg');
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('final rejection (not-found): deleted with its photo and a notice', async () => {
    seedItem({ scanId: 'gone1', label: 'Fake ID' });
    await mount();
    const result = await act(() => api().send('gone1'));
    expect(result).toMatchObject({ outcome: 'final', code: 'not-found' });
    expect(api().items).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
    expect(api().rejections).toEqual([
      { scanId: 'gone1', message: 'The report for Fake ID could not be sent and was deleted. This scan is no longer on record.' },
    ]);
    await act(async () => api().dismissRejection('gone1'));
    expect(api().rejections).toEqual([]);
  });

  it('not-authorized: signs out and keeps the item on disk', async () => {
    seedItem();
    await mount();
    fakeScans.__failNext(new ScanError('not-authorized'));
    await act(() => api().send('scan-1'));
    await waitFor(() => expect(fakeAuth.__persisted()).toBeNull());
    expect(reportOutboxFilesControl.names()).toEqual(['scan-1.jpg', 'scan-1.json']);
  });

  it('a missing photo file asks before sending without it (never sends silently)', async () => {
    seedItem({}, '/9j/seed');
    await mount();
    // The OS cleared the cache: the .jpg is gone.
    reportOutboxFilesControl.reset();
    reportOutboxFilesControl.seed('scan-1', { ...api().items[0] }, null);
    const result = await act(() => api().send('scan-1'));
    expect(result).toMatchObject({ outcome: 'fixable', code: 'photo-rejected' });
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });
});

it('privacy (AC23): nothing is sent on load; queued photos are only in the outbox folder', async () => {
  seedItem();
  await mount();
  expect(fakeScans.__calls.recordAction).toEqual([]);
  expect(reportOutboxFilesControl.photo('scan-1')).toBe('/9j/seed');
});

// Fix cycle 1, defect 3: the 24 h limit was applied only when the outbox loaded, so an item that
// turned 24 h old while the app ran was still sent.
describe('expiry while the app runs', () => {
  it('on foreground an item now older than 24 h is deleted with the notice, not sent', async () => {
    seedItem();
    await mount();
    expect(api().items).toHaveLength(1);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + REPORT_OUTBOX_MAX_AGE_MS);
    await emitAppState('active');
    await waitFor(() => expect(api().items).toEqual([]));
    expect(fakeScans.__calls.recordAction).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
    expect(api().notice).toBe('1 unsent report older than 24 hours was deleted.');
  });

  it('Send now (retryAll) deletes expired items first and sends the rest', async () => {
    seedItem({ scanId: 'scan-1', createdAt: new Date(Date.now() - 1000).toISOString() });
    seedItem({ scanId: 'old1', createdAt: new Date(Date.now() - REPORT_OUTBOX_MAX_AGE_MS + 5000).toISOString() });
    await mount();
    expect(api().items).toHaveLength(2);
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 10_000);
    await act(() => api().retryAll());
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
    expect(api().items).toEqual([]);
    expect(reportOutboxFilesControl.names()).toEqual([]);
  });

  it('a single send of an expired item is refused and the item deleted', async () => {
    seedItem();
    await mount();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + REPORT_OUTBOX_MAX_AGE_MS);
    await act(async () => {
      await expect(api().send('scan-1')).rejects.toThrow();
    });
    expect(fakeScans.__calls.recordAction).toEqual([]);
    expect(api().items).toEqual([]);
  });
});

// Fix cycle 1, defect 4: the resend loop kept going after an unmount or a sign-out, `send` did not
// check the item's owner, and each not-authorized answer signed out again.
describe('send stops with the session', () => {
  it('the resend loop stops when the provider unmounts mid-send', async () => {
    seedItem({ scanId: 'scan-1' });
    seedItem({ scanId: 'scan-2', createdAt: new Date(Date.now() - 30_000).toISOString() });
    const view = await mount();
    const hold = fakeScans.__hold();
    await emitAppState('active');
    await waitFor(() => expect(fakeScans.__calls.recordAction).toHaveLength(1));
    await view.unmount();
    await act(async () => {
      hold.release();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fakeScans.__calls.recordAction).toEqual([['scan-1', 'reported']]);
    // The unsent item stays on disk for the next start.
    expect(reportOutboxFilesControl.names()).toEqual(['scan-2.jpg', 'scan-2.json']);
  });

  it('not-authorized during Send now: one sign-out, and the other items are not sent', async () => {
    seedItem({ scanId: 'scan-1' });
    seedItem({ scanId: 'scan-2', createdAt: new Date(Date.now() - 30_000).toISOString() });
    await mount();
    const signOut = jest.spyOn(authService, 'signOut');
    fakeScans.__failNext(new ScanError('not-authorized'));
    await act(() => api().retryAll());
    await waitFor(() => expect(fakeAuth.__persisted()).toBeNull());
    expect(fakeScans.__calls.recordAction).toHaveLength(1);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(reportOutboxFilesControl.names()).toEqual(['scan-1.jpg', 'scan-1.json', 'scan-2.jpg', 'scan-2.json']);
  });

  it('two sends refused as not-authorized sign out once', async () => {
    seedItem({ scanId: 'scan-1' });
    seedItem({ scanId: 'scan-2' });
    await mount();
    const signOut = jest.spyOn(authService, 'signOut');
    jest.spyOn(scanService, 'recordAction').mockRejectedValue(new ScanError('not-authorized'));
    await act(async () => {
      await Promise.all([api().send('scan-1').catch(() => undefined), api().send('scan-2').catch(() => undefined)]);
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('send refuses an item of another user', async () => {
    await mount();
    const foreign = seedItem({ scanId: 'scan-9', ownerUid: 'someone-else' });
    await act(() => api().enqueue(foreign, '/9j/x'));
    await act(async () => {
      await expect(api().send('scan-9')).rejects.toThrow();
    });
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });
});
