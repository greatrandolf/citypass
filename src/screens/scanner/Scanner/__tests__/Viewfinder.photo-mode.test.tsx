/** ci-location-verification AC2, AC16: Viewfinder `mode`. Without it the Scanner's QR viewfinder is unchanged. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';

import { SCAN_GUIDE_TEXT, STOREFRONT_GUIDE_TEXT, Viewfinder, type ViewfinderHandle } from '@/screens/scanner/Scanner/Viewfinder';

import { cameraControl } from '../../../../../jest/fakes/camera';

jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => true,
}));

beforeEach(() => cameraControl.reset());

async function mount(mode?: 'qr' | 'photo') {
  const onScan = jest.fn();
  const ref = createRef<ViewfinderHandle>();
  await render(<Viewfinder ref={ref} active torch={false} checking={false} mode={mode} onRunningChange={() => undefined} onScan={onScan} />);
  expect(await screen.findByTestId('camera')).toBeOnTheScreen();
  return { onScan, ref };
}

it('without mode: the ID frame, "Fit the whole ID card inside the frame", and QR scans reach onScan', async () => {
  const { onScan } = await mount();
  expect(screen.getByTestId('id-frame')).toBeOnTheScreen();
  expect(screen.getByText(SCAN_GUIDE_TEXT)).toBeOnTheScreen();
  expect(SCAN_GUIDE_TEXT).toBe('Fit the whole ID card inside the frame');
  await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: 'CP1.a.b' });
  expect(onScan).toHaveBeenCalledWith('CP1.a.b');
});

it('photo mode: storefront pill, no ID frame, barcodes ignored, takePicture still works on the same preview', async () => {
  const { onScan, ref } = await mount('photo');
  expect(screen.getByText(STOREFRONT_GUIDE_TEXT)).toBeOnTheScreen();
  expect(STOREFRONT_GUIDE_TEXT).toBe('Point the camera at the storefront');
  expect(screen.queryByTestId('id-frame')).toBeNull();
  expect(screen.queryByText(SCAN_GUIDE_TEXT)).toBeNull();
  // The scanner settings stay set (toggling them rebinds the Android camera); results are ignored.
  expect(screen.getByTestId('camera')).toHaveProp('barcodeScannerSettings', { barcodeTypes: ['qr'] });
  await fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { type: 'qr', data: 'CP1.a.b' });
  expect(onScan).not.toHaveBeenCalled();
  await expect(ref.current?.takePicture()).resolves.toBe('file:///cache/Camera/test-photo.jpg');
});
