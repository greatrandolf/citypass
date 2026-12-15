/** scan-report-photo AC8–AC10: the result actions with and without a kept photo. Synthetic data only. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useScanHistory } from '@/hooks/use-scan-history';
import { authService, ScanError, scanService, type ScanResult } from '@/services';

import { PHOTO_HELPER_TEXT, ResultActions } from '..';
import { REPORT_NOTE_LABEL } from '../../ReportNote';
import { fakeQr, FAKE_VENDORS, TAMPERED_QR, TEST_INSPECTOR, type FakeAuthService, type FakeScanService } from '../../../../../../jest/fakes';
import { AppProviders } from '../../../../../../jest/providers';

const fakeAuth = authService as FakeAuthService;
const fakeScans = scanService as FakeScanService;
const PHOTO = 'file:///cache/report-photos/scan-1.jpg';

/** Adds `initial` to the history once signed in and renders the actions for its live entry. */
function Harness({ initial, photoUri, onViewPhoto }: { initial: ScanResult; photoUri: string | null; onViewPhoto?: () => void }) {
  const { status } = useAuth();
  const { add, get } = useScanHistory();
  const result = get(initial.scanId);
  useEffect(() => {
    if (status === 'signed-in' && !result) add(initial);
  }, [status, result, add, initial]);
  return result ? <ResultActions result={result} onScanNext={() => undefined} photoUri={photoUri} onViewPhoto={onViewPhoto} /> : null;
}

async function renderActions(token: string, photoUri: string | null, onViewPhoto = jest.fn()) {
  const result = await scanService.verifyQr(token);
  await render(
    <AppProviders>
      <Harness initial={result} photoUri={photoUri} onViewPhoto={onViewPhoto} />
    </AppProviders>,
  );
  await screen.findByTestId('scan-next');
  return { result, onViewPhoto };
}

beforeEach(() => {
  fakeAuth.__reset();
  fakeScans.__reset();
  fakeAuth.__signInAs(TEST_INSPECTOR);
});

describe('ResultActions', () => {
  it('reportable with a photo: View captured photo above Report, with the helper line; View calls onViewPhoto', async () => {
    const { onViewPhoto } = await renderActions(TAMPERED_QR, PHOTO);
    const view = screen.getByRole('button', { name: 'View captured photo of the ID card' });
    expect(screen.getByText('View captured photo')).toBeOnTheScreen();
    expect(screen.getByText(PHOTO_HELPER_TEXT)).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button').map((b) => b.props.testID);
    expect(buttons.indexOf('view-photo')).toBeLessThan(buttons.indexOf('action-primary'));
    await fireEvent.press(view);
    expect(onViewPhoto).toHaveBeenCalledTimes(1);
    expect(fakeScans.__calls.recordAction).toEqual([]);
  });

  it('reportable without a photo, or a valid result even if given one: no View button, no helper', async () => {
    await renderActions(TAMPERED_QR, null);
    expect(screen.queryByTestId('view-photo')).toBeNull();
    expect(screen.queryByText(PHOTO_HELPER_TEXT)).toBeNull();
  });

  it('a valid result never offers the photo', async () => {
    await renderActions(fakeQr(FAKE_VENDORS[0].id), PHOTO);
    expect(screen.queryByTestId('view-photo')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Log Verified Inspection' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([undefined]);
  });

  it('Report sends the photo; the done label says "with photo" and the View button goes away', async () => {
    await renderActions(TAMPERED_QR, PHOTO);
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · .+ · with photo$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: PHOTO }]);
    expect(screen.queryByTestId('view-photo')).toBeNull();
    expect(screen.queryByText(PHOTO_HELPER_TEXT)).toBeNull();
  });

  it('upload error → "Retry report" (and no "Report without photo"); a network error without a photo keeps the label', async () => {
    await renderActions(TAMPERED_QR, PHOTO);
    fakeScans.__failNext(new ScanError('upload'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByRole('button', { name: 'Retry report' })).toBeOnTheScreen();
    expect(screen.getByTestId('action-error')).toHaveTextContent('The photo did not upload. Check your connection and try again.');
    expect(screen.queryByTestId('report-without-photo')).toBeNull();
  });

  it('photo-rejected → "Report without photo" records without the photo', async () => {
    await renderActions(TAMPERED_QR, PHOTO);
    fakeScans.__failNext(new ScanError('photo-rejected'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Report without photo' }));
    expect(await screen.findByTestId('action-done')).toHaveAccessibleName(/^Reported · \d{1,2}:\d{2} (AM|PM)$/);
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ photoUri: PHOTO }, undefined]);
  });

  it('the View button is disabled while the report is being sent', async () => {
    await renderActions(TAMPERED_QR, PHOTO);
    const hold = fakeScans.__hold();
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(screen.getByTestId('view-photo')).toBeDisabled();
    await act(async () => hold.release());
    await screen.findByTestId('action-done');
  });

  // inspector-reports-log AC19, AC22: without the report outbox (no provider) the report is sent
  // directly, as before, now with the optional note.
  it('the note field is shown for an unrecorded report only, and its trimmed text is sent', async () => {
    await renderActions(TAMPERED_QR, null);
    const field = screen.getByLabelText(REPORT_NOTE_LABEL);
    expect(field).toHaveProp('maxLength', 500);
    await fireEvent.changeText(field, '  Vendor left before the check  ');
    expect(screen.getByText('32/500 characters')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    await screen.findByTestId('action-done');
    expect(fakeScans.__calls.recordActionOptions).toEqual([{ note: 'Vendor left before the check' }]);
    expect(screen.queryByLabelText(REPORT_NOTE_LABEL)).toBeNull();
  });

  it('a valid result shows no note field', async () => {
    await renderActions(fakeQr(FAKE_VENDORS[0].id), null);
    expect(screen.queryByLabelText(REPORT_NOTE_LABEL)).toBeNull();
  });

  it('without the outbox a network failure is not queued: the error shows and Report stays', async () => {
    await renderActions(TAMPERED_QR, null);
    fakeScans.__failNext(new ScanError('network'));
    await fireEvent.press(screen.getByRole('button', { name: 'Report Invalid ID' }));
    expect(await screen.findByTestId('action-error')).toHaveTextContent('Could not reach the registry. Check your connection and try again.');
    expect(screen.getByRole('button', { name: 'Report Invalid ID' })).toBeOnTheScreen();
    expect(screen.queryByTestId('report-not-sent')).toBeNull();
  });
});
