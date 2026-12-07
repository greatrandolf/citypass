/** Display-only hyphen-wrap join of the card reading. Synthetic data only (no real vendor data). */
import type { PrintedCard } from '@/services';

import { displayCardRead } from '../card-read-display';

const VENDOR_ID = 'CEB-VND-2026-0901';
const EXPIRY = '2027-11-24';

/** The reported shape: the name wraps at a hyphen and its continuation is read with the association. */
const WRAPPED: PrintedCard = {
  vendorId: VENDOR_ID,
  fullName: 'JUANITO REYES DELA-',
  associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
  businessType: 'DRY GOODS',
  expiryDate: EXPIRY,
};

describe('displayCardRead', () => {
  it('joins the reported hyphen wrap: name gets the continuation, association loses it', () => {
    expect(displayCardRead(WRAPPED)).toStrictEqual({
      vendorId: VENDOR_ID,
      fullName: 'JUANITO REYES DELA-CRUZ',
      associationName: 'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: EXPIRY,
    });
  });

  it.each([
    ['hyphen-minus', '-'],
    ['hyphen U+2010', '‐'],
    ['non-breaking hyphen U+2011', '‑'],
    ['figure dash U+2012', '‒'],
    ['en dash U+2013', '–'],
    ['em dash U+2014', '—'],
  ])('joins at an attached %s and keeps the dash as read', (_name, dash) => {
    const shown = displayCardRead({ ...WRAPPED, fullName: `JUANITO REYES DELA${dash}` });
    expect(shown.fullName).toBe(`JUANITO REYES DELA${dash}CRUZ`);
    expect(shown.associationName).toBe('SAMPLE PUBLIC MARKET VENDORS ASSOCIATION');
  });

  it('applies the same rule between association and business type', () => {
    const shown = displayCardRead({
      vendorId: VENDOR_ID,
      fullName: 'ALPHA TESTVENDOR',
      associationName: 'SAMPLE MARKET VEN-',
      businessType: 'DORS DRY GOODS',
    });
    expect(shown).toStrictEqual({
      vendorId: VENDOR_ID,
      fullName: 'ALPHA TESTVENDOR',
      associationName: 'SAMPLE MARKET VEN-DORS',
      businessType: 'DRY GOODS',
    });
  });

  it('a reading without a trailing dash is returned deep-equal to the input', () => {
    const card: PrintedCard = {
      vendorId: VENDOR_ID,
      fullName: 'ALPHA B. TESTVENDOR',
      associationName: 'TEST VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: EXPIRY,
    };
    expect(displayCardRead(card)).toStrictEqual(card);
  });

  it.each(['JUAN CRUZ -', 'JUAN CRUZ--', '-'])('a spaced, double or lone dash (%j) is not joined', (fullName) => {
    const card = { ...WRAPPED, fullName };
    expect(displayCardRead(card)).toStrictEqual(card);
  });

  it('never empties the next field: a single-word next field is not joined', () => {
    const card: PrintedCard = { vendorId: VENDOR_ID, fullName: 'JUANITO REYES DELA-', associationName: 'CRUZ' };
    expect(displayCardRead(card)).toStrictEqual(card);
  });

  it('a missing next field is left unchanged', () => {
    const card: PrintedCard = { vendorId: VENDOR_ID, fullName: 'JUANITO REYES DELA-' };
    expect(displayCardRead(card)).toStrictEqual(card);
    const noBusiness: PrintedCard = { vendorId: VENDOR_ID, associationName: 'SAMPLE MARKET VEN-' };
    expect(displayCardRead(noBusiness)).toStrictEqual(noBusiness);
  });

  it('a null next field (untyped input) is left unchanged', () => {
    // Defensive: data from outside TypeScript may carry null instead of an absent field.
    const card = { vendorId: VENDOR_ID, fullName: 'JUANITO REYES DELA-', associationName: null } as unknown as PrintedCard;
    expect(displayCardRead(card)).toStrictEqual(card);
  });

  it('a next field starting with a dash is not joined', () => {
    const card = { ...WRAPPED, associationName: '-CRUZ SAMPLE VENDORS ASSOCIATION' };
    expect(displayCardRead(card)).toStrictEqual(card);
  });

  it('does not mutate a frozen input and copies vendorId / expiryDate unchanged', () => {
    const input = Object.freeze({ ...WRAPPED });
    const shown = displayCardRead(input);
    expect(shown).not.toBe(input);
    expect(input).toStrictEqual(WRAPPED);
    expect(shown.vendorId).toBe(VENDOR_ID);
    expect(shown.expiryDate).toBe(EXPIRY);
  });
});
