/** card-read-progress CRP4, CRP7, CRP24: the pure merge and progress rules. Synthetic data only. */
import type { CardReading } from '@/utils/card-ocr';
import { isReadingComplete, parseCardText, toPrintedCard } from '@/utils/card-ocr';
import {
  EMPTY_READING,
  isReadingFull,
  mergeCardReading,
  progressOf,
  readCountText,
  readFields,
  readProgress,
} from '@/utils/card-read-progress';

const ID_A = 'CEB-VND-2026-0418';
const ID_B = 'CEB-VND-2026-0135';

const reading = (over: Partial<CardReading>): CardReading => ({ ...EMPTY_READING, ...over });

const FULL: CardReading = {
  vendorId: ID_A,
  fullName: 'ALPHA TESTVENDOR',
  associationName: 'TEST VENDORS ASSOCIATION',
  businessType: 'DRY GOODS',
  expiryDate: '2099-12-31',
};

describe('mergeCardReading (D1)', () => {
  it('1. a photo without a Vendor ID contributes nothing', () => {
    const previous = reading({ vendorId: ID_A, fullName: 'ALPHA TESTVENDOR' });
    const next = { ...FULL, vendorId: null };
    const result = mergeCardReading(previous, next);
    expect(result).toEqual({ reading: previous, restarted: false });
    // Also before any ID was read.
    expect(mergeCardReading(EMPTY_READING, next)).toEqual({ reading: EMPTY_READING, restarted: false });
  });

  it('2. the first photo with an ID becomes the merged reading', () => {
    const next = reading({ vendorId: ID_A, fullName: 'ALPHA TESTVENDOR', expiryDate: '2099-12-31' });
    expect(mergeCardReading(EMPTY_READING, next)).toEqual({ reading: next, restarted: false });
  });

  it('3. a different Vendor ID restarts from the new photo and never combines the two IDs (CRP7)', () => {
    const previous = reading({ vendorId: ID_A, fullName: 'ALPHA TESTVENDOR', associationName: 'TEST ASSOC', expiryDate: '2099-12-31' });
    const next = reading({ vendorId: ID_B });
    const result = mergeCardReading(previous, next);
    expect(result).toEqual({ reading: next, restarted: true });
    expect(toPrintedCard(result.reading)).toEqual({ vendorId: ID_B });
    // Later photos of card B merge on B only.
    const later = mergeCardReading(result.reading, reading({ vendorId: ID_B, fullName: 'BETA', expiryDate: '2030-01-01' }));
    expect(later.restarted).toBe(false);
    expect(toPrintedCard(later.reading)).toEqual({ vendorId: ID_B, fullName: 'BETA', expiryDate: '2030-01-01' });
  });

  describe('4. the same Vendor ID', () => {
    it('takes the three text fields together from a photo that read a strict superset', () => {
      const previous = reading({ vendorId: ID_A, fullName: 'ALPHA' });
      const next = reading({ vendorId: ID_A, fullName: 'ALPHA TESTVENDOR', associationName: 'TEST ASSOC' });
      expect(mergeCardReading(previous, next).reading).toEqual(next);
    });

    it('keeps the merged text fields when the new photo read the same set (not a strict superset)', () => {
      const previous = reading({ vendorId: ID_A, fullName: 'ALPHA', associationName: 'TEST ASSOC' });
      const next = reading({ vendorId: ID_A, fullName: 'ALPHA TESTVENDOR', associationName: 'OTHER' });
      expect(mergeCardReading(previous, next).reading).toEqual(previous);
    });

    it('keeps the merged text fields when the new photo read fewer or different fields; never mixes two photos', () => {
      const previous = reading({ vendorId: ID_A, fullName: 'ALPHA', associationName: 'TEST ASSOC' });
      expect(mergeCardReading(previous, reading({ vendorId: ID_A, fullName: 'X' })).reading).toEqual(previous);
      // Not a superset (association missing), though it read more fields: kept as is.
      const disjoint = reading({ vendorId: ID_A, fullName: 'X', businessType: 'DRY GOODS' });
      expect(mergeCardReading(previous, disjoint).reading).toEqual(previous);
    });

    it('CRP4: a wrapped name split differently on two photos takes photo 2 text fields exactly', () => {
      const photo1 = reading({
        vendorId: ID_A,
        fullName: 'MARIA VICTORIA F.',
        associationName: 'GALLARDO OSMENA TEST ASSOC',
        businessType: null,
      });
      const photo2 = reading({
        vendorId: ID_A,
        fullName: 'MARIA VICTORIA F. GALLARDO OSMENA',
        associationName: 'TEST ASSOC',
        businessType: 'DRY GOODS',
      });
      const merged = mergeCardReading(photo1, photo2).reading;
      expect({ fullName: merged.fullName, associationName: merged.associationName, businessType: merged.businessType }).toEqual({
        fullName: photo2.fullName,
        associationName: photo2.associationName,
        businessType: photo2.businessType,
      });
    });

    it('keeps the first expiry read and fills it in from a later photo', () => {
      const first = reading({ vendorId: ID_A, fullName: 'ALPHA', expiryDate: '2099-12-31' });
      expect(mergeCardReading(first, reading({ vendorId: ID_A, expiryDate: '2030-01-01' })).reading.expiryDate).toBe('2099-12-31');
      const none = reading({ vendorId: ID_A, fullName: 'ALPHA' });
      const filled = mergeCardReading(none, reading({ vendorId: ID_A, expiryDate: '2099-12-31' })).reading;
      expect(filled).toEqual({ ...none, expiryDate: '2099-12-31' });
    });

    it('does not mutate its inputs', () => {
      const previous = Object.freeze(reading({ vendorId: ID_A, fullName: 'ALPHA' }));
      const next = Object.freeze({ ...FULL });
      expect(() => mergeCardReading(previous, next)).not.toThrow();
      expect(previous.associationName).toBeNull();
    });
  });

  it('the read count never decreases for any sequence of readings with the same Vendor ID (property)', () => {
    // Every combination of the four optional fields, as photos in many orders.
    const values = {
      fullName: 'ALPHA TESTVENDOR',
      associationName: 'TEST ASSOC',
      businessType: 'DRY GOODS',
      expiryDate: '2099-12-31',
    } as const;
    const keys = Object.keys(values) as (keyof typeof values)[];
    const photos: CardReading[] = [];
    for (let mask = 0; mask < 1 << keys.length; mask += 1) {
      const over: Partial<CardReading> = { vendorId: ID_A };
      keys.forEach((k, i) => {
        if (mask & (1 << i)) over[k] = values[k];
      });
      photos.push(reading(over));
    }
    // Deterministic pseudo-random sequences.
    let seed = 7;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let run = 0; run < 500; run += 1) {
      let merged = EMPTY_READING;
      let count = 0;
      for (let step = 0; step < 6; step += 1) {
        const photo = rand() < 0.15 ? { ...photos[15], vendorId: null } : photos[Math.floor(rand() * photos.length)];
        const result = mergeCardReading(merged, photo);
        expect(result.restarted).toBe(false);
        merged = result.reading;
        const next = readProgress(merged).read;
        expect(next).toBeGreaterThanOrEqual(count);
        count = next;
      }
    }
  });
});

describe('progress', () => {
  it.each([
    [0, 0],
    [1, 20],
    [2, 40],
    [3, 60],
    [4, 80],
    [5, 100],
  ])('%i of 5 read is %i%%', (read, percent) => {
    expect(progressOf(read)).toEqual({ read, total: 5, percent });
  });

  it('readProgress counts the read fields', () => {
    expect(readProgress(EMPTY_READING)).toEqual({ read: 0, total: 5, percent: 0 });
    expect(readProgress(reading({ vendorId: ID_A, expiryDate: '2099-12-31', fullName: 'A' }))).toEqual({
      read: 3,
      total: 5,
      percent: 60,
    });
    expect(readProgress(FULL).percent).toBe(100);
  });

  it('readFields lists the read fields in checklist order', () => {
    expect(readFields(EMPTY_READING)).toEqual([]);
    expect(readFields(reading({ expiryDate: '2099-12-31', businessType: 'X', vendorId: ID_A }))).toEqual([
      'vendorId',
      'businessType',
      'expiryDate',
    ]);
    expect(readFields(FULL)).toEqual(['vendorId', 'fullName', 'associationName', 'businessType', 'expiryDate']);
  });

  it('isReadingFull only with all five details', () => {
    expect(isReadingFull(FULL)).toBe(true);
    expect(isReadingFull(EMPTY_READING)).toBe(false);
    for (const field of readFields(FULL)) {
      expect(isReadingFull({ ...FULL, [field]: null })).toBe(false);
    }
  });

  it('count text', () => {
    expect(readCountText(0)).toBe('0 of 5 details read');
    expect(readCountText(3)).toBe('3 of 5 details read');
    expect(readCountText(5)).toBe('All 5 details read');
  });
});

describe('photo-box initials across photos (scan-report-photo AC2)', () => {
  const ID = 'ID NO: CEB-VND-2026-0135';
  const FOOTER = ['Nestor Dionson Archival', 'Cebu City Mayor', 'Valid Until: Nov 27, 2027'];

  it('a photo that read only "JJ" for the name is replaced by a later full photo', () => {
    const first = parseCardText([ID, 'JJ', 'PLAZA SUGBO VENDORS ASSOCIATION', 'PEARL', ...FOOTER]);
    expect(isReadingComplete(first)).toBe(false);
    const second = parseCardText([ID, 'JJ', 'JOEL JELMANI', 'PLAZA SUGBO VENDORS ASSOCIATION', 'PEARL', ...FOOTER]);
    const merged = mergeCardReading(mergeCardReading(EMPTY_READING, first).reading, second).reading;
    expect(merged.fullName).toBe('JOEL JELMANI');
    expect(merged.associationName).toBe('PLAZA SUGBO VENDORS ASSOCIATION');
    expect(merged.businessType).toBe('PEARL');
    expect(isReadingComplete(merged)).toBe(true);
  });
});
