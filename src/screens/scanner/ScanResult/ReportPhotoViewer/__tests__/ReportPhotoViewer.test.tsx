/** scan-report-photo AC11: the captured-photo viewer, in light and dark mode. Synthetic data only. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Colors, MinTouchTarget } from '@/constants/theme';
import type { ScanResult } from '@/services';

import { PHOTO_GONE_TEXT, PHOTO_PRIVACY_NOTE, ReportPhotoViewer } from '..';
import { setOsColorScheme } from '../../../../../../jest/os-color-scheme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual<typeof import('../../../../../../jest/os-color-scheme')>('../../../../../../jest/os-color-scheme')
    .colorSchemeModule,
);

const RESULT: ScanResult = {
  scanId: 'scan-9',
  status: 'not-registered',
  method: 'qr',
  vendor: null,
  checkedId: 'CEB-VND-2026-9999',
  checkedAt: '2026-11-25T02:42:00.000Z',
  printedId: 'CEB-VND-2026-9999',
};
const URI = 'file:///cache/report-photos/scan-9.jpg';

afterEach(() => act(() => setOsColorScheme('light')));

async function open(onClose = jest.fn()) {
  await render(<ReportPhotoViewer visible uri={URI} result={RESULT} onClose={onClose} />);
  return onClose;
}

describe('ReportPhotoViewer', () => {
  it('shows the photo (image role, label with the status title), the status title, label and icon, the time and the privacy note', async () => {
    await open();
    const image = screen.getByRole('image', { name: 'Captured photo of the ID card. Result: Unregistered / Not Found' });
    expect(image).toHaveProp('source', [{ uri: URI }]);
    expect(image).toHaveProp('contentFit', 'contain');
    // Fix cycle 1, D3: no memory or disk cache copy may outlive the deleted local file.
    expect(image).toHaveProp('cachePolicy', 'none');
    expect(screen.getByText('Unregistered / Not Found')).toBeOnTheScreen();
    expect(screen.getByText('Not Found')).toBeOnTheScreen();
    expect(screen.getByTestId('viewer-status')).toHaveAccessibleName(/^Unregistered \/ Not Found\. Not Found\. Checked at \d{1,2}:42 (AM|PM)$/);
    expect(screen.getByText(PHOTO_PRIVACY_NOTE)).toBeOnTheScreen();
    expect(screen.getByTestId('report-photo-viewer')).toHaveProp('animationType', 'slide');
    expect(screen.getByTestId('report-photo-viewer')).toHaveProp('statusBarTranslucent', true);
  });

  it('Close photo (44 pt or larger) and the Android back button call onClose', async () => {
    const onClose = await open();
    const close = screen.getByRole('button', { name: 'Close photo' });
    expect(close).toHaveStyle({ width: MinTouchTarget, height: MinTouchTarget });
    await fireEvent.press(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => screen.getByTestId('report-photo-viewer').props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('a missing file shows "The photo is no longer available." with Close', async () => {
    const onClose = await open();
    await fireEvent(screen.getByTestId('report-photo'), 'error', { nativeEvent: { error: 'file not found' } });
    expect(screen.queryByTestId('report-photo')).toBeNull();
    expect(screen.getByText(PHOTO_GONE_TEXT)).toHaveProp('accessibilityRole', 'alert');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveStyle({ minHeight: MinTouchTarget });
    await fireEvent.press(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(['light', 'dark'] as const)('uses the %s theme tokens', async (scheme) => {
    setOsColorScheme(scheme);
    await open();
    const c = Colors[scheme];
    expect(screen.getByTestId('viewer-status')).toHaveStyle({ backgroundColor: c.errorContainer, borderColor: c.error });
    expect(screen.getByText('Unregistered / Not Found')).toHaveStyle({ color: c.onErrorContainer });
    expect(screen.getByText(PHOTO_PRIVACY_NOTE)).toHaveStyle({ color: c.onSurfaceVariant });
    expect(screen.getByText('Captured photo')).toHaveStyle({ color: c.onSurface });
  });
});
