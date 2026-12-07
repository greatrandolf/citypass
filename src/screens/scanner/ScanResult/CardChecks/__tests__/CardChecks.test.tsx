/**
 * Regression: a wrapped name ("MARIA VICTORIA F." / "GALLARDO") that the device read with the
 * association. The server matches the fields across the line boundary; the comparison list must
 * then not show the device's own split next to a "Matches" badge. Synthetic data only.
 */
import { render, screen } from '@testing-library/react-native';

import type { FieldCheck, PrintedCard, ScanVendor } from '@/services';

import { CardChecks } from '..';
import { AppProviders } from '../../../../../../jest/providers';

const OWNER: ScanVendor = {
  id: 'CEB-VND-2026-0069',
  fullName: 'MARIA VICTORIA F. GALLARDO',
  associationName: 'OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION',
  businessType: 'Banana cue',
  expiryDate: '2027-11-24',
  photoPath: null,
};

/** What the device read: the name's second line went with the association. */
const READ: PrintedCard = {
  vendorId: 'CEB-VND-2026-0069',
  fullName: 'MARIA VICTORIA F.',
  associationName: 'GALLARDO OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION',
  businessType: 'BANANA CUE',
  expiryDate: '2027-11-30',
};

const checks = (statuses: Partial<Record<FieldCheck['field'], FieldCheck['status']>>): FieldCheck[] =>
  (['vendorId', 'fullName', 'associationName', 'businessType', 'expiryDate'] as const).map((field) => ({
    field,
    status: statuses[field] ?? 'match',
  }));

async function renderCompare(fieldChecks: FieldCheck[], owner: ScanVendor | null = OWNER, values: PrintedCard = READ) {
  await render(
    <AppProviders>
      <CardChecks variant="compare" checks={fieldChecks} values={values} owner={owner} />
    </AppProviders>,
  );
}

const label = (field: string) => screen.getByTestId(`card-check-${field}`).props.accessibilityLabel as string;

describe('CardChecks compare: matched text fields read across a line boundary', () => {
  it("matched name and association show the owner's values, not the device's split", async () => {
    // Only the expiry differs, so the card is still id-mismatch and the list is shown.
    await renderCompare(checks({ expiryDate: 'mismatch' }));
    expect(label('fullName')).toBe('Name: Matches, MARIA VICTORIA F. GALLARDO');
    expect(label('associationName')).toBe('Association: Matches, OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION');
    expect(label('businessType')).toBe('Business type: Matches, Banana cue');
    expect(screen.getByText('MARIA VICTORIA F. GALLARDO')).toBeOnTheScreen();
    expect(screen.queryByText('MARIA VICTORIA F.')).toBeNull();
    expect(screen.queryByText(READ.associationName!)).toBeNull();
  });

  it('a mismatched field still shows what was read; vendor ID and expiry always show the read value', async () => {
    await renderCompare(checks({ fullName: 'mismatch', expiryDate: 'mismatch' }));
    expect(label('fullName')).toBe('Name: Does not match, read as MARIA VICTORIA F.');
    expect(label('vendorId')).toBe('Vendor ID: Matches, read as CEB-VND-2026-0069');
    expect(label('expiryDate')).toMatch(/^Valid until: Does not match, read as /);
    expect(label('expiryDate')).toContain('30');
  });

  it('an unread field stays Not read even with an owner', async () => {
    const { businessType: _notRead, ...read } = READ;
    await renderCompare(checks({ businessType: 'unread', expiryDate: 'mismatch' }), OWNER, read);
    expect(label('businessType')).toBe('Business type: Not read');
  });

  it('without an owner the read values are shown', async () => {
    await renderCompare(checks({ expiryDate: 'mismatch' }), null);
    expect(label('fullName')).toBe('Name: Matches, read as MARIA VICTORIA F.');
  });
});

describe('CardChecks compare: a name wrapped at a hyphen (display only, no real vendor data)', () => {
  const WRAP_OWNER: ScanVendor = {
    id: 'CEB-VND-2026-0901',
    fullName: 'JUANITA SAMPLE OWNER',
    associationName: 'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
    businessType: 'Dry goods',
    expiryDate: '2027-11-24',
    photoPath: null,
  };

  /** The raw reading: the name's continuation after the hyphen was read with the association. */
  const wrappedRead = (): PrintedCard => ({
    vendorId: 'CEB-VND-2026-0901',
    fullName: 'JUANITO REYES DELA-',
    associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
    businessType: 'DRY GOODS',
    expiryDate: '2027-11-24',
  });

  it('shows the name joined at the hyphen and the association without the continuation', async () => {
    await renderCompare(checks({ fullName: 'mismatch', associationName: 'mismatch' }), WRAP_OWNER, wrappedRead());
    expect(screen.getByText('JUANITO REYES DELA-CRUZ')).toBeOnTheScreen();
    expect(screen.getByText('SAMPLE PUBLIC MARKET VENDORS ASSOCIATION')).toBeOnTheScreen();
    expect(screen.queryByText('JUANITO REYES DELA-')).toBeNull();
    expect(screen.queryByText('CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION')).toBeNull();
    expect(label('fullName')).toBe('Name: Does not match, read as JUANITO REYES DELA-CRUZ');
    expect(label('associationName')).toBe('Association: Does not match, read as SAMPLE PUBLIC MARKET VENDORS ASSOCIATION');
  });

  it("name mismatch + association match: joined read name, owner's association", async () => {
    const owner = { ...WRAP_OWNER, associationName: 'SAMPLE PUBLIC MARKET UNITED VENDORS ASSOCIATION' };
    await renderCompare(checks({ fullName: 'mismatch' }), owner, wrappedRead());
    expect(label('fullName')).toBe('Name: Does not match, read as JUANITO REYES DELA-CRUZ');
    expect(label('associationName')).toBe('Association: Matches, SAMPLE PUBLIC MARKET UNITED VENDORS ASSOCIATION');
    expect(screen.getByText('SAMPLE PUBLIC MARKET UNITED VENDORS ASSOCIATION')).toBeOnTheScreen();
  });

  it('leaves the values passed in (the stored cardRead) raw after render', async () => {
    const values = wrappedRead();
    await renderCompare(checks({ fullName: 'mismatch', associationName: 'mismatch' }), WRAP_OWNER, values);
    expect(values).toStrictEqual(wrappedRead());
  });
});
