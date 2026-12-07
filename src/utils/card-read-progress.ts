/**
 * Progress of the automatic card read (card-read-progress D1, D2). Pure, so every rule is unit tested.
 *
 * The photos of one automatic run are merged, anchored on the Vendor ID:
 * 1. A photo without a Vendor ID contributes nothing (its details cannot be tied to a card).
 * 2. The first photo with an ID becomes the merged reading; its ID is the run's anchor.
 * 3. A different Vendor ID is another card: the merge restarts from that photo (`restarted`).
 * 4. The same Vendor ID: the expiry first read is kept, and the three text fields (name,
 *    association, business type) are taken **together from one photo**: the newer photo's group
 *    replaces the merged one only when the fields it read are a strict superset of those merged.
 *
 * Why one photo for the text group: the server's `compareCard`
 * (citypass-backend/functions/src/lib/printed-card.ts) re-splits the words of the three text fields
 * at the record's field boundaries, assuming they are one card's text in card order. Mixing fields
 * from two photos (split differently by OCR) could duplicate or lose words between fields and give
 * a false "Does not match".
 *
 * The checklist shows exactly what is sent: ticks and percent come from the merged reading, and
 * `toPrintedCard(merged)` is the request body. "Read" never means "matches".
 */
import type { CardField } from '@/services/scans';

import type { CardReading } from './card-ocr';
import { CARD_FIELDS } from './scan-status';

/** Nothing read yet. */
export const EMPTY_READING: CardReading = Object.freeze({
  vendorId: null,
  fullName: null,
  associationName: null,
  businessType: null,
  expiryDate: null,
});

/** How many printed details the checklist tracks. */
export const CARD_DETAIL_COUNT = 5;

type TextField = 'fullName' | 'associationName' | 'businessType';
const TEXT_FIELDS: readonly TextField[] = ['fullName', 'associationName', 'businessType'];

export type MergeResult = {
  reading: CardReading;
  /** True when a different Vendor ID replaced the anchor, so progress started again. */
  restarted: boolean;
};

function readTextFields(reading: CardReading): TextField[] {
  return TEXT_FIELDS.filter((f) => reading[f] !== null);
}

/** `next` read every text field `previous` read, plus at least one more. */
function isStrictSuperset(next: readonly TextField[], previous: readonly TextField[]): boolean {
  return next.length > previous.length && previous.every((f) => next.includes(f));
}

/** Merges the reading of a new photo into the run's merged reading (rules in the file header). */
export function mergeCardReading(previous: CardReading, next: CardReading): MergeResult {
  if (next.vendorId === null) return { reading: previous, restarted: false };
  if (previous.vendorId === null) return { reading: { ...next }, restarted: false };
  if (next.vendorId !== previous.vendorId) return { reading: { ...next }, restarted: true };
  const takeText = isStrictSuperset(readTextFields(next), readTextFields(previous));
  const text = takeText ? next : previous;
  return {
    reading: {
      vendorId: previous.vendorId,
      fullName: text.fullName,
      associationName: text.associationName,
      businessType: text.businessType,
      expiryDate: previous.expiryDate ?? next.expiryDate,
    },
    restarted: false,
  };
}

/** The fields that were read, in checklist (`CARD_FIELDS`) order. */
export function readFields(reading: CardReading): CardField[] {
  return CARD_FIELDS.map((c) => c.field).filter((f) => reading[f] !== null);
}

export type ReadProgress = { read: number; total: typeof CARD_DETAIL_COUNT; percent: number };

/** Count of read details and the whole-number percent (0, 20, 40, 60, 80 or 100). */
export function progressOf(read: number): ReadProgress {
  return { read, total: CARD_DETAIL_COUNT, percent: Math.round((read / CARD_DETAIL_COUNT) * 100) };
}

export function readProgress(reading: CardReading): ReadProgress {
  return progressOf(readFields(reading).length);
}

/** All five printed details were read. */
export function isReadingFull(reading: CardReading): boolean {
  return readFields(reading).length === CARD_DETAIL_COUNT;
}

/** "3 of 5 details read", or "All 5 details read". */
export function readCountText(read: number): string {
  return read === CARD_DETAIL_COUNT ? `All ${CARD_DETAIL_COUNT} details read` : `${read} of ${CARD_DETAIL_COUNT} details read`;
}
