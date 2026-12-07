import { isVendorIdFormat, normalizeVendorIdInput, VENDOR_ID_PATTERN } from '@/utils/vendor-id';

describe('vendor ID input', () => {
  it('normalizes typed input', () => {
    expect(normalizeVendorIdInput('  ceb-vnd-2026-0418 ')).toBe('CEB-VND-2026-0418');
  });

  it.each([
    ['CEB-VND-2026-0418', true],
    ['CEB-VND-2025-0001', true],
    ['CEB-VND-2026-9999', true],
    ['CEB-VND-9999-0000', false],
    ['CEB-VND-2026-0000', false],
    ['CEB-VND-26-0418', false],
    ['CEB-VND-2026-418', false],
    ['CEB-VND-2026-04180', false],
    ['XEB-VND-2026-0418', false],
    ['', false],
  ])('%p → %p', (value, ok) => {
    expect(isVendorIdFormat(value)).toBe(ok);
  });

  it('is the plan pattern', () => {
    expect(VENDOR_ID_PATTERN.source).toBe('^CEB-VND-\\d{4}-\\d{4}$');
  });
});
