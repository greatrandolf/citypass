/** Vendor IDs look like `CEB-VND-2026-0418` (same pattern the backend accepts). */
export const VENDOR_ID_PATTERN = /^CEB-VND-\d{4}-\d{4}$/;

export const VENDOR_ID_PLACEHOLDER = 'CEB-VND-2026-0418';

export const VENDOR_ID_FORMAT_MESSAGE = 'Enter an ID like CEB-VND-2026-0418.';

/** Trims and upper-cases what was typed. */
export function normalizeVendorIdInput(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Pattern match plus sequence >= 0001, as the backend's `parseVendorId` requires. */
export function isVendorIdFormat(value: string): boolean {
  return VENDOR_ID_PATTERN.test(value) && Number(value.slice(-4)) >= 1;
}
