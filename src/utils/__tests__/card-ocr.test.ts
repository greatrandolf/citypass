/** Card OCR parsing with synthetic OCR line arrays (no real vendor data). */
import {
  findVendorId,
  isInitialsShaped,
  isReadingComplete,
  normalizeOcrVendorId,
  parseCardText,
  parseValidUntil,
  placeholderInitials,
  toLines,
  toPrintedCard,
} from '../card-ocr';

const CLEAN = [
  'CEBU CITY HALL — CITYPASS',
  'CEBU CITY VENDORS ACCREDITATION',
  'ID NO: CEB-VND-2026-0418',
  'TESTVENDOR, ALPHA B.',
  'TEST VENDORS ASSOCIATION',
  'DRY GOODS',
  'Sample Issuer Person',
  'Cebu City Mayor',
  'Valid Until: Nov 24, 2027',
];

describe('normalizeOcrVendorId (mirrors the backend lib/printed-card.ts)', () => {
  it.each([
    ['CEB-VND-2026-0418', 'CEB-VND-2026-0418'],
    ['  ceb-vnd-2026-0418 ', 'CEB-VND-2026-0418'],
    ['CEB - VND - 2026 - 0418', 'CEB-VND-2026-0418'],
    ['CEB-VND-2O26-O418', 'CEB-VND-2026-0418'],
    ['CEB-VND-2026-04l8', 'CEB-VND-2026-0418'],
    ['CEB-VND-2026-04I8', 'CEB-VND-2026-0418'],
    ['CEB-VND-2026-04|8', 'CEB-VND-2026-0418'],
    ['CEB-VND-2026-O13S', 'CEB-VND-2026-0135'],
    ['CEB-VND-2O26-0B18', 'CEB-VND-2026-0818'],
  ])('%j → %j', (raw, expected) => {
    expect(normalizeOcrVendorId(raw)).toBe(expected);
  });

  it('swaps digits only in the year/sequence groups, never in CEB / VND', () => {
    expect(normalizeOcrVendorId('C3B-VND-2026-0418')).toBe('C3B-VND-2026-0418');
    expect(normalizeOcrVendorId('CEB-VND-2026-04X8')).toBe('CEB-VND-2026-04X8');
    expect(normalizeOcrVendorId('not an id')).toBe('NOT AN ID');
  });
});

describe('findVendorId', () => {
  it('finds the ID anywhere in a line, with spaces and swaps', () => {
    expect(findVendorId('ID NO: CEB-VND-2026-0418')).toBe('CEB-VND-2026-0418');
    expect(findVendorId('ID NO:CEB - VND - 2O26 - O4l8')).toBe('CEB-VND-2026-0418');
    expect(findVendorId('id no: ceb-vnd-2026-0418')).toBe('CEB-VND-2026-0418');
  });

  it('rejects sequence 0000, short groups and trailing digits', () => {
    expect(findVendorId('CEB-VND-2026-0000')).toBeNull();
    expect(findVendorId('CEB-VND-26-0418')).toBeNull();
    expect(findVendorId('CEB-VND-2026-04189')).toBeNull();
    expect(findVendorId('TESTVENDOR, ALPHA B.')).toBeNull();
  });
});

describe('parseValidUntil', () => {
  it.each([
    ['Valid Until: Nov 24, 2027', '2027-11-24'],
    ['VALID UNTIL: JAN 5, 2028', '2028-01-05'],
    ['Valid Until Feb 29 2028', '2028-02-29'],
    ['Valid Until: November 24, 2027', '2027-11-24'],
    ['Va1id Unti1: Nov 26, 2O27', '2027-11-26'],
    ['VAL|D UNT|L: DEC O5, 2O28', '2028-12-05'],
  ])('%j → %j', (text, iso) => {
    expect(parseValidUntil(text)).toBe(iso);
  });

  it.each(['Valid Until: Feb 30, 2027', 'Valid Until: Xyz 1, 2027', 'Nov 24, 2027', ''])('%j → null', (text) => {
    expect(parseValidUntil(text)).toBeNull();
  });
});

describe('parseCardText', () => {
  it('clean OCR lines', () => {
    const reading = parseCardText(CLEAN);
    expect(reading).toEqual({
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'TESTVENDOR, ALPHA B.',
      associationName: 'TEST VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: '2027-11-24',
    });
    expect(isReadingComplete(reading)).toBe(true);
  });

  it('OCR digit swaps in the ID', () => {
    const lines = [...CLEAN];
    lines[2] = 'ID NO: CEB-VND-2O26-O4l8';
    expect(parseCardText(lines).vendorId).toBe('CEB-VND-2026-0418');
  });

  it('extra, blank and noise lines; blocks with several lines; label and ID split', () => {
    const reading = parseCardText([
      '  ',
      'CEBU CITY HALL — CITYPASS\nCEBU CITY VENDORS ACCREDITATION',
      '',
      'ID NO:',
      'CEB-VND-2026-0418',
      '|',
      '••',
      'TESTVENDOR,   ALPHA B.\nTEST VENDORS ASSOCIATION',
      '   DRY GOODS  ',
      'Valid Until:',
      'Nov 24, 2027',
      'CP1.abc.def',
    ]);
    expect(reading).toEqual({
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'TESTVENDOR, ALPHA B.',
      associationName: 'TEST VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: '2027-11-24',
    });
  });

  it('prefers the ID on the ID NO line over another ID-looking line', () => {
    const reading = parseCardText(['CEB-VND-2026-0999', 'ID NO: CEB-VND-2026-0418', 'TESTVENDOR, ALPHA B.']);
    expect(reading.vendorId).toBe('CEB-VND-2026-0418');
    expect(reading.fullName).toBe('TESTVENDOR, ALPHA B.');
  });

  it('missing fields are null; no ID or no name is incomplete', () => {
    const noId = parseCardText(['TESTVENDOR, ALPHA B.', 'TEST VENDORS ASSOCIATION']);
    expect(noId.vendorId).toBeNull();
    expect(noId.fullName).toBe('TESTVENDOR, ALPHA B.');
    expect(isReadingComplete(noId)).toBe(false);

    const onlyId = parseCardText(['ID NO: CEB-VND-2026-0418', 'Valid Until: Nov 24, 2027']);
    expect(onlyId).toEqual({
      vendorId: 'CEB-VND-2026-0418',
      fullName: null,
      associationName: null,
      businessType: null,
      expiryDate: '2027-11-24',
    });
    expect(isReadingComplete(onlyId)).toBe(false);

    expect(parseCardText([])).toEqual({
      vendorId: null,
      fullName: null,
      associationName: null,
      businessType: null,
      expiryDate: null,
    });
  });

  it('regression: a wrapped association block stays one field; the next block is the business type', () => {
    // ML Kit blocks as read from a real card layout (synthetic text): the association wraps onto two lines.
    const reading = parseCardText([
      'CP',
      'CEBU CITY HALL — CITYPASS\nCEBU CITY VENDORS ACCREDITATION',
      'ID NO: CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'SAMPLE TESTING UNITED VENDORS\nASSOCIATION',
      'QA TEST',
      'Sample Issuer Person',
      'Cebu City Mayor',
      'Va1id Unti1: Nov 26, 2O27',
    ]);
    expect(reading).toEqual({
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'ALPHA TESTVENDOR',
      associationName: 'SAMPLE TESTING UNITED VENDORS ASSOCIATION',
      businessType: 'QA TEST',
      expiryDate: '2027-11-26',
    });
  });

  it('regression: the wrapped association split into two blocks is still joined', () => {
    const reading = parseCardText([
      'ID NO: CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'SAMPLE TESTING UNITED VENDORS',
      'ASSOCIATION',
      'QA TEST',
      'Sample Issuer Person\nCebu City Mayor\nValid Until: Nov 26, 2027',
    ]);
    expect(reading.fullName).toBe('ALPHA TESTVENDOR');
    expect(reading.associationName).toBe('SAMPLE TESTING UNITED VENDORS ASSOCIATION');
    expect(reading.businessType).toBe('QA TEST');
    expect(reading.expiryDate).toBe('2027-11-26');
  });

  it('regression: the association\'s wrapped tail grouped with the business type is split by line', () => {
    // Real ML Kit grouping seen on a device (synthetic text): "ASSOCIATION" and the business type share a block.
    const reading = parseCardText([
      'ID NO: CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'SAMPLE TESTING UNITED VENDORS',
      'ASSOCIATION\nQA TEST',
      'Sample Issuer Person',
      'Cebu City Mayor',
      'Valid Until: Nov 26, 2027',
    ]);
    expect(reading.fullName).toBe('ALPHA TESTVENDOR');
    expect(reading.associationName).toBe('SAMPLE TESTING UNITED VENDORS ASSOCIATION');
    expect(reading.businessType).toBe('QA TEST');
  });

  it("regression: a wrapped name's second line in the association's block keeps every word in card order", () => {
    // ML Kit grouping from a real card layout (synthetic text). Without layout data the device cannot
    // tell where the name ends; the server re-splits the words at the record's boundaries
    // (printed-card.ts compareCard), which needs the words of the three fields in card order.
    const reading = parseCardText([
      'ID NO: CEB-VND-2026-0069',
      'MARIA VICTORIA F.',
      'GALLARDO\nOSMENA SANCIANGKO UNITED\nVENDORS ASSOCIATION',
      'BANANA CUE',
      'Sample Issuer Person',
      'Cebu City Mayor',
      'Valid Until: Nov 24, 2027',
    ]);
    const words = [reading.fullName, reading.associationName, reading.businessType].join(' ');
    expect(words).toBe('MARIA VICTORIA F. GALLARDO OSMENA SANCIANGKO UNITED VENDORS ASSOCIATION BANANA CUE');
    expect(reading.businessType).toBe('BANANA CUE');
    expect(toPrintedCard(reading)).toMatchObject({ vendorId: 'CEB-VND-2026-0069', expiryDate: '2027-11-24' });
  });

  it('a name that wraps inside its own block stays the name', () => {
    const reading = parseCardText([
      'ID NO: CEB-VND-2026-0418',
      'ALPHA BRAVO CHARLIE\nTESTVENDOR-SAMPLE',
      'TEST VENDORS ASSOCIATION',
      'DRY GOODS',
      'Sample Issuer Person',
      'Cebu City Mayor',
    ]);
    expect(reading.fullName).toBe('ALPHA BRAVO CHARLIE TESTVENDOR-SAMPLE');
    expect(reading.associationName).toBe('TEST VENDORS ASSOCIATION');
    expect(reading.businessType).toBe('DRY GOODS');
  });

  it('the issuer name above "… Mayor" is never read as a detail', () => {
    const reading = parseCardText([
      'ID NO: CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'TEST VENDORS ASSOCIATION',
      'Sample Issuer Person',
      'Cebu City Mayor',
    ]);
    expect(reading.associationName).toBe('TEST VENDORS ASSOCIATION');
    expect(reading.businessType).toBeNull();
  });

  describe('the business type right above "… Mayor" is kept (verifier-business-type-before-mayor)', () => {
    // User report: a card with a 2-line association and business type "KEYCHAIN" showed the business
    // type as "ASSOCIATION". The line above "Cebu City Mayor" was always dropped as the issuer, so when
    // OCR read the issuer elsewhere, joined it to the Mayor line or missed it, the business type was
    // dropped instead. Synthetic data only.
    const HEAD = ['CEBU CITY FEDERATION OF\nAMBULANT VENDORS\nASSOCIATION', 'AT', 'ID NO: CEB-VND-2026-0418', 'ALPHA B. TESTVENDOR'];
    const ASSOC = 'SAMPLE UNITED VENDORS and PHOTOGRAPHERS\nASSOCIATION';
    const VALID = 'Valid Until: Dec 08, 2027';
    const EXPECTED = {
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'ALPHA B. TESTVENDOR',
      associationName: 'SAMPLE UNITED VENDORS and PHOTOGRAPHERS ASSOCIATION',
      businessType: 'KEYCHAIN',
      expiryDate: '2027-12-08',
    };
    it.each<[string, string[]]>([
      ['issuer above Mayor (the printed order)', [...HEAD, ASSOC, 'KEYCHAIN', 'Nestor Dionson Archival\nCebu City Mayor', VALID]],
      ['issuer read after Mayor', [...HEAD, ASSOC, 'KEYCHAIN', 'Cebu City Mayor', 'Nestor Dionson Archival', VALID]],
      ['issuer not read', [...HEAD, ASSOC, 'KEYCHAIN', 'Cebu City Mayor', VALID]],
      ['issuer joined to the Mayor line', [...HEAD, ASSOC, 'KEYCHAIN', 'Nestor Dionson Archival Cebu City Mayor', VALID]],
      ['issuer read in upper case with OCR slips', [...HEAD, ASSOC, 'KEYCHAIN', 'NESTOR D1ONSON ARCHlVAL', 'Cebu City Mayor', VALID]],
      ['issuer in the business type block', [...HEAD, ASSOC, 'KEYCHAIN\nNestor Dionson Archival', 'Cebu City Mayor', VALID]],
    ])('%s → business type KEYCHAIN', (_, blocks) => {
      expect(toPrintedCard(parseCardText(blocks))).toStrictEqual(EXPECTED);
    });

    it('an upper-case issuer read elsewhere is never a detail', () => {
      const reading = parseCardText([...HEAD, ASSOC, 'KEYCHAIN', 'Cebu City Mayor', 'NESTOR DIONSON ARCHIVAL', VALID]);
      expect(reading.businessType).toBe('KEYCHAIN');
    });

    it('the issuer read with O/0 and L/1 slips above Mayor is dropped', () => {
      const blocks = [...HEAD, ASSOC, 'KEYCHAIN', 'NESTOR DI0NSON ARCHIVA1', 'Cebu City Mayor', VALID];
      expect(toPrintedCard(parseCardText(blocks))).toStrictEqual(EXPECTED);
    });

    // Fix cycle 1: the issuer's surnames alone are never fixed text; vendor details containing them
    // are read in full. Synthetic data only.
    it.each<[string, string[], Partial<typeof EXPECTED>]>([
      [
        'a name containing DIONSON',
        ['ID NO: CEB-VND-2026-0418', 'MARIA L. DIONSON', ASSOC, 'KEYCHAIN', 'Nestor Dionson Archival', 'Cebu City Mayor', VALID],
        { fullName: 'MARIA L. DIONSON' },
      ],
      [
        'a name containing ARCHIVAL',
        ['ID NO: CEB-VND-2026-0418', 'PEDRO S. ARCHIVAL', ASSOC, 'KEYCHAIN', 'Nestor Dionson Archival', 'Cebu City Mayor', VALID],
        { fullName: 'PEDRO S. ARCHIVAL' },
      ],
      [
        'an association DIONSON VENDORS ASSOCIATION',
        [...HEAD, 'DIONSON VENDORS ASSOCIATION', 'KEYCHAIN', 'Nestor Dionson Archival', 'Cebu City Mayor', VALID],
        { associationName: 'DIONSON VENDORS ASSOCIATION' },
      ],
      [
        'a business type containing ARCHIVAL right above Mayor',
        [...HEAD, ASSOC, 'ARCHIVAL PRINTS', 'Cebu City Mayor', VALID],
        { businessType: 'ARCHIVAL PRINTS' },
      ],
    ])('%s is read in full', (_, blocks, override) => {
      expect(toPrintedCard(parseCardText(blocks))).toStrictEqual({ ...EXPECTED, ...override });
    });
  });

  it('send path pin: a name wrapped at a hyphen is sent as read, never joined (no real vendor data)', () => {
    // The display-only join lives in card-read-display.ts (CardChecks). Joining here changed server
    // verdicts for other cards; the server's compareCard re-splits the words at the record's boundaries.
    const blocks = [
      'ID NO: CEB-VND-2026-0901',
      'JUANITO REYES DELA-',
      'CRUZ',
      'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
      'DRY GOODS',
      'Sample Issuer Person',
      'Cebu City Mayor',
      'Valid Until: Nov 24, 2027',
    ];
    expect(toPrintedCard(parseCardText(blocks))).toStrictEqual({
      vendorId: 'CEB-VND-2026-0901',
      fullName: 'JUANITO REYES DELA-',
      associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: '2027-11-24',
    });
  });

  describe('official-background front layout (ID and details beside the photo, Valid Until beside the QR)', () => {
    // Portal `IdCard` / `buildIdCardsHtml` reading order: header, ID NO, NAME, association,
    // business type, Valid Until, issuer, "Cebu City Mayor". Synthetic data only.
    const OFFICIAL = [
      'OFFICIAL SEAL',
      'CEBU CITY FEDERATION OF',
      'AMBULANT VENDORS',
      'ASSOCIATION',
      'ID NO:',
      'CEB-VND-2026-0418',
      'ALPHA TESTVENDOR',
      'TEST VENDORS',
      'ASSOCIATION',
      'DRY GOODS',
      'Valid Until: Nov 24, 2027',
      'Nestor Dionson Archival Sr.',
      'Cebu City Mayor',
    ];
    const EXPECTED = {
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'ALPHA TESTVENDOR',
      associationName: 'TEST VENDORS ASSOCIATION',
      businessType: 'DRY GOODS',
      expiryDate: '2027-11-24',
    };

    it('reads every field, ignoring the header before the ID', () => {
      const reading = parseCardText(OFFICIAL);
      expect(reading).toEqual(EXPECTED);
      expect(isReadingComplete(reading)).toBe(true);
    });

    it('reads every field with the photo initials "AT" between the ID and the name', () => {
      const lines = [...OFFICIAL];
      lines.splice(lines.indexOf('ALPHA TESTVENDOR'), 0, 'AT');
      expect(parseCardText(lines)).toEqual(EXPECTED);
    });

    it('reads every field with the Valid Until date on its own line and the QR read as noise', () => {
      const lines = [...OFFICIAL];
      lines.splice(lines.indexOf('Valid Until: Nov 24, 2027'), 1, 'Valid Until:', 'Nov 24, 2027', '▪ ▪');
      expect(parseCardText(lines)).toEqual(EXPECTED);
    });
  });

  it('toLines splits blocks and collapses spaces', () => {
    expect(toLines(['A  B\nC', ' ', 'D\r\nE'])).toEqual(['A B', 'C', 'D', 'E']);
  });
});

describe('fields over the server limit (200 chars) are treated as not read', () => {
  const LONG = 'X'.repeat(201);

  it('parseCardText reads an over-long detail line as not read, without shifting the other fields', () => {
    const lines = [...CLEAN];
    lines[4] = LONG; // association line
    expect(parseCardText(lines)).toEqual({
      vendorId: 'CEB-VND-2026-0418',
      fullName: 'TESTVENDOR, ALPHA B.',
      associationName: null,
      businessType: 'DRY GOODS',
      expiryDate: '2027-11-24',
    });
  });

  it('a 200-char field is still read', () => {
    const lines = [...CLEAN];
    lines[5] = 'Y'.repeat(200);
    expect(parseCardText(lines).businessType).toBe('Y'.repeat(200));
  });

  it('toPrintedCard never sends a field over 200 chars', () => {
    expect(
      toPrintedCard({
        vendorId: 'CEB-VND-2026-0418',
        fullName: LONG,
        associationName: 'TEST VENDORS ASSOCIATION',
        businessType: LONG,
        expiryDate: '2027-11-24',
      }),
    ).toEqual({ vendorId: 'CEB-VND-2026-0418', associationName: 'TEST VENDORS ASSOCIATION', expiryDate: '2027-11-24' });
  });
});

/**
 * scan-report-photo Part 1: the photo-box initials ("JJ") printed on a card without a vendor photo
 * are never read as a detail. The JOEL JELMANI strings are the user's reported card text (OCR
 * fixtures only).
 */
describe('photo-box initials (scan-report-photo AC1–AC3)', () => {
  const HEADER = ['CEBU CITY HALL — CITYPASS', 'CEBU CITY VENDORS ACCREDITATION'];
  const ID = 'ID NO: CEB-VND-2026-0135';
  const NAME = 'JOEL JELMANI';
  const ASSOC = 'PLAZA SUGBO VENDORS ASSOCIATION';
  const TYPE = 'PEARL';
  const FOOTER = ['Nestor Dionson Archival', 'Cebu City Mayor', 'Valid Until: Nov 27, 2027'];
  const EXPECTED = {
    vendorId: 'CEB-VND-2026-0135',
    fullName: 'JOEL JELMANI',
    associationName: 'PLAZA SUGBO VENDORS ASSOCIATION',
    businessType: 'PEARL',
    expiryDate: '2027-11-27',
  };
  const fields = (r: ReturnType<typeof parseCardText>) => [r.fullName, r.associationName, r.businessType];

  it('placeholderInitials mirrors the portal rule (first + last word, upper case)', () => {
    expect(placeholderInitials('JOEL JELMANI')).toBe('JJ');
    expect(placeholderInitials('juan dela cruz')).toBe('JC');
    expect(placeholderInitials('PEARL')).toBe('P');
    expect(placeholderInitials('  ')).toBe('');
  });

  it.each([
    ['JJ', true],
    ['J J', true],
    ['JJ.', true],
    ['JJ,', true],
    ['ICE', false],
    ['BBQ', false],
    ['J', false],
    ['jj', false],
    ['J.J.', false],
  ])('isInitialsShaped(%j) → %j', (line, expected) => {
    expect(isInitialsShaped(line)).toBe(expected);
  });

  it.each<[string, string[]]>([
    ['(a) "JJ" before the ID line', [...HEADER, 'JJ', ID, NAME, ASSOC, TYPE, ...FOOTER]],
    ['(b) "JJ" as its own block right after the ID line (reported bug)', [...HEADER, ID, 'JJ', NAME, ASSOC, TYPE, ...FOOTER]],
    ['(c) between the name and the association', [...HEADER, ID, NAME, 'JJ', ASSOC, TYPE, ...FOOTER]],
    ['(d) after the business type, before the issuer', [...HEADER, ID, NAME, ASSOC, TYPE, 'JJ', ...FOOTER]],
    ['(e) inside the name block', [...HEADER, ID, `JJ\n${NAME}`, ASSOC, TYPE, ...FOOTER]],
    ['(f) the spaced variant "J J"', [...HEADER, ID, 'J J', NAME, ASSOC, TYPE, ...FOOTER]],
    ['trailing punctuation "JJ."', [...HEADER, ID, 'JJ.', NAME, ASSOC, TYPE, ...FOOTER]],
  ])('%s → every field read, no "JJ"', (_, blocks) => {
    const reading = parseCardText(blocks);
    expect(reading).toEqual(EXPECTED);
    expect(fields(reading).join(' ')).not.toMatch(/\bJ ?J\b/);
    expect(isReadingComplete(reading)).toBe(true);
  });

  it('(g) the name not read: "JJ" takes the name slot, the rest stays in place, incomplete (AC2)', () => {
    const reading = parseCardText([...HEADER, ID, 'JJ', ASSOC, TYPE, ...FOOTER]);
    expect(reading).toEqual({ ...EXPECTED, fullName: null });
    expect(fields(reading).join(' ')).not.toContain('JJ');
    expect(isReadingComplete(reading)).toBe(false);
    expect(toPrintedCard(reading)).toStrictEqual({
      vendorId: 'CEB-VND-2026-0135',
      associationName: ASSOC,
      businessType: TYPE,
      expiryDate: '2027-11-27',
    });
  });

  it('a name wrapped over two lines still gives its full-name initials', () => {
    const reading = parseCardText([ID, 'JS', 'JUAN\nDELA SAMPLE', 'TEST VENDORS ASSOCIATION', 'DRY GOODS']);
    expect(reading.fullName).toBe('JUAN DELA SAMPLE');
    expect(fields(reading)).not.toContain('JS');
  });

  describe('must keep (AC3)', () => {
    it('a 3-letter business type ("ICE") is never initials-shaped', () => {
      const reading = parseCardText([ID, 'IVAN ESPINO', 'TEST VENDORS ASSOCIATION', 'ICE', ...FOOTER]);
      expect(reading.businessType).toBe('ICE');
    });

    it('a wrapped name suffix "JR" stays part of the name', () => {
      const reading = parseCardText([ID, 'JUAN DELA CRUZ\nJR', 'TEST VENDORS ASSOCIATION', 'DRY GOODS', ...FOOTER]);
      expect(reading.fullName).toBe('JUAN DELA CRUZ JR');
      expect(reading.associationName).toBe('TEST VENDORS ASSOCIATION');
      expect(reading.businessType).toBe('DRY GOODS');
    });

    // Fix cycle 1, D1: the initials are only matched against runs that could be the printed name,
    // never against a run spanning the association or business type.
    it.each<[string, string[], [string, string, string]]>([
      [
        'wrapped "JR" with business type "RICE" (name … RICE would give "JR")',
        [ID, 'JUAN DELA CRUZ\nJR', ASSOC, 'RICE', ...FOOTER],
        ['JUAN DELA CRUZ JR', ASSOC, 'RICE'],
      ],
      [
        // Its own block, so `splitDetails` puts it at the association's start; it is kept in card
        // order and the server's boundary re-split moves it back into the name.
        '"JR" as its own block after the name, business type "RICE"',
        [ID, 'JUAN DELA CRUZ', 'JR', ASSOC, 'RICE', ...FOOTER],
        ['JUAN DELA CRUZ', `JR ${ASSOC}`, 'RICE'],
      ],
      [
        'wrapped "IV" with business type "VEGETABLES"',
        [ID, 'ISIDRO SANTOS\nIV', ASSOC, 'VEGETABLES', ...FOOTER],
        ['ISIDRO SANTOS IV', ASSOC, 'VEGETABLES'],
      ],
      [
        '2-letter business type equal to name + association initials ("TV")',
        [ID, 'TOMAS REYES', 'CARBON VENDORS', 'TV', ...FOOTER],
        ['TOMAS REYES', 'CARBON VENDORS', 'TV'],
      ],
    ])('a real 2-letter line is kept: %s', (_, blocks, expected) => {
      expect(fields(parseCardText(blocks))).toEqual(expected);
    });

    it('the photo initials of a suffixed name are still dropped ("JJ" for "JUAN DELA CRUZ JR")', () => {
      const leading = parseCardText([ID, 'JJ', 'JUAN DELA CRUZ\nJR', ASSOC, 'RICE', ...FOOTER]);
      expect(fields(leading)).toEqual(['JUAN DELA CRUZ JR', ASSOC, 'RICE']);
      const trailing = parseCardText([ID, 'JUAN DELA CRUZ\nJR', ASSOC, 'RICE', 'JJ', ...FOOTER]);
      expect(fields(trailing)).toEqual(['JUAN DELA CRUZ JR', ASSOC, 'RICE']);
    });

    // Fix cycle 2, D7: after the name the app cannot tell a photo box "JR" (for "JUAN REYES") from
    // the suffix of "JUAN REYES JR", so a generational suffix line is never dropped there; the
    // server's `stripRecordInitials` removes it only when the record's name lacks it.
    it.each<[string, string[], [string, string, string]]>([
      ['wrapped "JR" equal to the initials of "JUAN REYES"', [ID, 'JUAN REYES\nJR', ASSOC, 'RICE', ...FOOTER], ['JUAN REYES JR', ASSOC, 'RICE']],
      ['"JR" as its own block after "JUAN REYES"', [ID, 'JUAN REYES', 'JR', ASSOC, 'RICE', ...FOOTER], ['JUAN REYES', `JR ${ASSOC}`, 'RICE']],
      ['wrapped "JR" after "JOSE MARIA REYES"', [ID, 'JOSE MARIA REYES\nJR', ASSOC, 'RICE', ...FOOTER], ['JOSE MARIA REYES JR', ASSOC, 'RICE']],
      ['wrapped "SR" after "SANTIAGO RAMOS"', [ID, 'SANTIAGO RAMOS\nSR', ASSOC, 'RICE', ...FOOTER], ['SANTIAGO RAMOS SR', ASSOC, 'RICE']],
      ['wrapped "JR." with a trailing period', [ID, 'JUAN REYES\nJR.', ASSOC, 'RICE', ...FOOTER], ['JUAN REYES JR.', ASSOC, 'RICE']],
      ['wrapped "IV" after "ISIDRO VILLA"', [ID, 'ISIDRO VILLA\nIV', ASSOC, 'RICE', ...FOOTER], ['ISIDRO VILLA IV', ASSOC, 'RICE']],
      ['"JR" after the business type', [ID, 'JUAN REYES', ASSOC, 'RICE', 'JR', ...FOOTER], ['JUAN REYES', `${ASSOC} RICE`, 'JR']],
    ])('a generational suffix after the name is never dropped: %s', (_, blocks, expected) => {
      expect(fields(parseCardText(blocks))).toEqual(expected);
    });

    it('a photo-box "JR" read before the name of "JUAN REYES" is still dropped (no suffix is printed before the name)', () => {
      expect(fields(parseCardText([ID, 'JR', 'JUAN REYES', ASSOC, 'RICE', ...FOOTER]))).toEqual(['JUAN REYES', ASSOC, 'RICE']);
      expect(fields(parseCardText([ID, 'JR\nJUAN REYES', ASSOC, 'RICE', ...FOOTER]))).toEqual(['JUAN REYES', ASSOC, 'RICE']);
    });

    it('an unmatched 2-letter business type ("TV") is kept, in card order', () => {
      const reading = parseCardText([ID, 'ALPHA TESTVENDOR', 'TEST VENDORS ASSOCIATION', 'TV', ...FOOTER]);
      expect(fields(reading)).toEqual(['ALPHA TESTVENDOR', 'TEST VENDORS ASSOCIATION', 'TV']);
    });

    it('known limit (fails safe): a 2-letter business type equal to the name initials is sent as not read', () => {
      const reading = parseCardText([ID, 'TOMAS VILLA', 'TEST VENDORS ASSOCIATION', 'TV', ...FOOTER]);
      expect(reading.fullName).toBe('TOMAS VILLA');
      expect(reading.associationName).toBe('TEST VENDORS ASSOCIATION');
      expect(reading.businessType).toBeNull();
    });
  });
});

/**
 * Defect: the card was scanned on a monitor with the portal's open account menu in view; OCR read
 * the officer's display name and role ("dolfsupreme" / "Super Admin") among the card's details and
 * they were taken as the name. The card prints the NAME and the business type in upper case, so a
 * mostly lower-case line is not card text. Synthetic card data.
 */
describe('screen text that is not card text (mostly lower-case lines)', () => {
  const ID = 'ID NO: CEB-VND-2026-0418';
  const NAME = 'TESTVENDOR, ALPHA B.';
  const ASSOC = 'TEST VENDORS ASSOCIATION';
  const TYPE = 'DRY GOODS';
  const MENU = ['dolfsupreme', 'Super Admin'];
  const FOOTER = ['Sample Issuer Person', 'Cebu City Mayor', 'Valid Until: Nov 24, 2027'];
  const EXPECTED = {
    vendorId: 'CEB-VND-2026-0418',
    fullName: NAME,
    associationName: ASSOC,
    businessType: TYPE,
    expiryDate: '2027-11-24',
  };

  it.each<[string, string[]]>([
    ['right after the ID line (reported)', [ID, ...MENU, NAME, ASSOC, TYPE, ...FOOTER]],
    ['as one block right after the ID line', [ID, MENU.join('\n'), NAME, ASSOC, TYPE, ...FOOTER]],
    ['as misread on the device ("dolfsuprem" / "Superr Admin")', [ID, 'dolfsuprem\nSuperr Admin', NAME, ASSOC, TYPE, ...FOOTER]],
    ['between the name and the association', [ID, NAME, ...MENU, ASSOC, TYPE, ...FOOTER]],
    ['after the business type', [ID, NAME, ASSOC, TYPE, ...MENU, ...FOOTER]],
    ['between the association and the business type', [ID, NAME, ASSOC, ...MENU, TYPE, ...FOOTER]],
    ['with a wrapped association', [ID, ...MENU, NAME, 'TEST VENDORS', 'ASSOCIATION', TYPE, ...FOOTER]],
  ])('%s → every field is the card text', (_, blocks) => {
    expect(parseCardText(blocks)).toEqual(EXPECTED);
  });

  it('with the photo-box initials before the menu lines, the initials are still dropped', () => {
    expect(parseCardText([ID, 'TA', ...MENU, NAME, ASSOC, TYPE, ...FOOTER])).toEqual(EXPECTED);
  });

  it('the menu lines alone after the ID give no name (incomplete, nothing sent as the name)', () => {
    const reading = parseCardText([ID, ...MENU, ...FOOTER]);
    expect(reading.fullName).toBeNull();
    expect(isReadingComplete(reading)).toBe(false);
  });

  describe('OCR case slips in real upper-case card text are kept', () => {
    it.each<[string, string[], [string, string, string]]>([
      ['"l" read for "I"', [ID, 'MARlA ISABEL', 'PLAZA SUGBO VENDORS ASSOClATlON', 'DRY GOODS'], ['MARlA ISABEL', 'PLAZA SUGBO VENDORS ASSOClATlON', 'DRY GOODS']],
      ['a lone "lV" suffix line', [ID, 'ISIDRO SANTOS\nlV', ASSOC, TYPE], ['ISIDRO SANTOS lV', ASSOC, TYPE]],
      ['an occasional lower-case letter in a long line', [ID, 'JUAN DELA CRuZ', 'SAMPLE PUBLiC MARKET VENDORS', TYPE], ['JUAN DELA CRuZ', 'SAMPLE PUBLiC MARKET VENDORS', TYPE]],
      ['a "Jr." suffix', [ID, 'JUAN DELA CRUZ Jr.', ASSOC, TYPE], ['JUAN DELA CRUZ Jr.', ASSOC, TYPE]],
      ['a wrapped "Sr." suffix line', [ID, 'SANTIAGO RAMOS\nSr.', ASSOC, TYPE], ['SANTIAGO RAMOS Sr.', ASSOC, TYPE]],
      ['an accented name', [ID, 'JOSÉ PEÑA', ASSOC, TYPE], ['JOSÉ PEÑA', ASSOC, TYPE]],
    ])('%s', (_, blocks, expected) => {
      const r = parseCardText(blocks);
      expect([r.fullName, r.associationName, r.businessType]).toEqual(expected);
    });
  });

  // The portal prints the association as stored (no upper-casing), so a mixed-case association is
  // real card text: kept when it is the only text between the name and the business type.
  it.each<[string, string[]]>([
    ['one line', [ID, NAME, 'Plaza Sugbo Vendors Association', TYPE, ...FOOTER]],
    ['wrapped', [ID, NAME, 'Plaza Sugbo Vendors\nAssociation', TYPE, ...FOOTER]],
    ['in the name block', [ID, `${NAME}\nPlaza Sugbo Vendors Association`, TYPE, ...FOOTER]],
  ])('a mixed-case association between the name and the business type is kept (%s)', (_, blocks) => {
    const r = parseCardText(blocks);
    expect([r.fullName, r.associationName, r.businessType]).toEqual([NAME, 'Plaza Sugbo Vendors Association', TYPE]);
  });

  it('a mixed-case association with the name not read (photo initials only) stays in the association slot', () => {
    const r = parseCardText([ID, 'TA', 'Plaza Sugbo Vendors Association', TYPE, ...FOOTER]);
    expect([r.fullName, r.associationName, r.businessType]).toEqual([null, 'Plaza Sugbo Vendors Association', TYPE]);
  });

  // About 1 in 5 printed names wraps onto 2 lines. Each case is read as it was before the lower-case
  // filter, with and without the account-menu lines read right after the ID line.
  describe('a 2-line name with a mixed-case association (fix cycle 3 regression)', () => {
    const NAME_BLOCK = 'MARIA VICTORIA F.\nGALLARDO';
    const MIXED = 'Plaza Sugbo Vendors Association';
    const BANANA = 'BANANA CUE';
    const withAndWithoutMenu = (blocks: string[]): [string, string[]][] => [
      ['card text only', [ID, ...blocks, ...FOOTER]],
      ['menu lines after the ID line', [ID, ...MENU, ...blocks, ...FOOTER]],
      ['menu lines as one block after the ID line', [ID, MENU.join('\n'), ...blocks, ...FOOTER]],
    ];

    it.each(withAndWithoutMenu([NAME_BLOCK, MIXED, BANANA]))('name in one block, one-line association (%s)', (_, blocks) => {
      const r = parseCardText(blocks);
      expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F. GALLARDO', MIXED, BANANA]);
    });

    it.each(withAndWithoutMenu([NAME_BLOCK, 'Plaza Sugbo Vendors\nAssociation', BANANA]))(
      'name in one block, wrapped association in one block (%s)',
      (_, blocks) => {
        const r = parseCardText(blocks);
        expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F. GALLARDO', MIXED, BANANA]);
      },
    );

    it.each(withAndWithoutMenu([NAME_BLOCK, 'Plaza Sugbo Vendors', 'Association', BANANA]))(
      'name in one block, association wrapped over two blocks (%s)',
      (_, blocks) => {
        const r = parseCardText(blocks);
        expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F. GALLARDO', MIXED, BANANA]);
      },
    );

    it.each(withAndWithoutMenu(['MG', NAME_BLOCK, MIXED, BANANA]))('photo initials, then the name block (%s)', (_, blocks) => {
      const r = parseCardText(blocks);
      expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F. GALLARDO', MIXED, BANANA]);
    });

    it.each(withAndWithoutMenu([NAME_BLOCK, 'MG', MIXED, BANANA]))('photo initials after the name block (%s)', (_, blocks) => {
      const r = parseCardText(blocks);
      expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F. GALLARDO', MIXED, BANANA]);
    });

    it.each(withAndWithoutMenu(['RANDOLF OMALSA\nDINI-AY', 'Carbon Market Vendors Association', 'DRY GOODS']))(
      'a hyphenated 2-line name (%s)',
      (_, blocks) => {
        const r = parseCardText(blocks);
        expect([r.fullName, r.associationName, r.businessType]).toEqual([
          'RANDOLF OMALSA DINI-AY',
          'Carbon Market Vendors Association',
          'DRY GOODS',
        ]);
      },
    );

    it.each(withAndWithoutMenu(['AMORA, CONSOLACION\nABADIANO', MIXED, 'FISH']))('a comma 2-line name (%s)', (_, blocks) => {
      const r = parseCardText(blocks);
      expect([r.fullName, r.associationName, r.businessType]).toEqual(['AMORA, CONSOLACION ABADIANO', MIXED, 'FISH']);
    });

    it.each(withAndWithoutMenu([NAME_BLOCK, 'PLAZA SUGBO VENDORS ASSOCIATION', BANANA]))(
      'name in one block, upper-case association (unchanged) (%s)',
      (_, blocks) => {
        const r = parseCardText(blocks);
        expect([r.fullName, r.associationName, r.businessType]).toEqual([
          'MARIA VICTORIA F. GALLARDO',
          'PLAZA SUGBO VENDORS ASSOCIATION',
          BANANA,
        ]);
      },
    );

    // KNOWN LIMIT. Before the lower-case filter this read name "MARIA VICTORIA F." and association
    // "GALLARDO Plaza Sugbo Vendors Association"; the server's re-split (compareCard) then matched all
    // three fields. With the filter it is the same line shape as an upper-case association followed by
    // screen text before the business type ([NAME, ASSOC, menu, TYPE] above, which must drop the menu):
    // without layout data the two cannot be told apart, so the mixed-case association is dropped and
    // "GALLARDO" is read as the association (the server reports a mismatch).
    it.each(withAndWithoutMenu(['MARIA VICTORIA F.', 'GALLARDO', MIXED, BANANA]))(
      'known limit: the name as two separate blocks drops a mixed-case association (%s)',
      (_, blocks) => {
        const r = parseCardText(blocks);
        expect([r.fullName, r.associationName, r.businessType]).toEqual(['MARIA VICTORIA F.', 'GALLARDO', BANANA]);
      },
    );

    // KNOWN LIMIT (same reading as before the lower-case filter). An upper-case association read in the
    // name's block, then screen text, then the business type has the same shape as a 2-line name block,
    // a mixed-case association and the business type (the cases above); the card reading wins.
    it('known limit: screen text after an association read in the name block is read as the association', () => {
      const r = parseCardText([ID, `${NAME}\n${ASSOC}`, ...MENU, TYPE, ...FOOTER]);
      expect([r.fullName, r.associationName, r.businessType]).toEqual([`${NAME} ${ASSOC}`, 'dolfsupreme Super Admin', TYPE]);
      // The same block without screen text is unchanged.
      const clean = parseCardText([ID, `${NAME}\n${ASSOC}`, TYPE, ...FOOTER]);
      expect([clean.fullName, clean.associationName, clean.businessType]).toEqual([NAME, ASSOC, TYPE]);
    });

    it('the name as two separate blocks with an upper-case association keeps every word in card order (unchanged)', () => {
      const r = parseCardText([ID, ...MENU, 'MARIA VICTORIA F.', 'GALLARDO', 'PLAZA SUGBO VENDORS ASSOCIATION', BANANA, ...FOOTER]);
      expect([r.fullName, r.associationName, r.businessType]).toEqual([
        'MARIA VICTORIA F.',
        'GALLARDO PLAZA SUGBO VENDORS ASSOCIATION',
        BANANA,
      ]);
    });
  });
});
