/**
 * TEST-ONLY helpers for the two-step camera flow: scan a QR, then (for CityPass-shaped codes) type
 * the Vendor ID printed on the card. Lives outside `__tests__/` so it is not itself a test.
 */
import { fireEvent, screen } from 'expo-router/testing-library';

import { isCityPassShaped, unverifiedVendorId } from '@/utils/qr-payload';

/** Fires one camera barcode event. */
export async function scanQr(data: string): Promise<void> {
  await fireEvent(await screen.findByTestId('camera'), 'barcodeScanned', { type: 'qr', data });
}

/** Types into the printed-ID step and presses Check. */
export async function enterPrintedId(printedId: string): Promise<void> {
  await fireEvent.changeText(await screen.findByLabelText('Printed Vendor ID'), printedId);
  await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
}

/**
 * Scans `token` and, when the printed-ID step opens, enters `printedId` (default: the ID in the
 * token, i.e. a card whose printed ID matches its QR).
 */
export async function scanCard(token: string, printedId?: string): Promise<void> {
  await scanQr(token);
  if (!isCityPassShaped(token)) return;
  await enterPrintedId(printedId ?? unverifiedVendorId(token) ?? 'CEB-VND-2026-0001');
}
