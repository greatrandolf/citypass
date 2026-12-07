import type { PrintedCard } from '@/services';

/** Dashes OCR returns at a hyphen wrap: - ‐ ‑ ‒ – — (U+002D, U+2010–U+2014). */
const DASHES = new Set(['-', '‐', '‑', '‒', '–', '—']);

/** `text` ends with a dash attached to a preceding non-space, non-dash character ("DINI-"). */
function endsWithAttachedDash(text: string): boolean {
  if (text.length < 2) return false;
  const last = text[text.length - 1];
  const before = text[text.length - 2];
  return DASHES.has(last) && !/\s/.test(before) && !DASHES.has(before);
}

type Pair = [string | undefined, string | undefined];

/**
 * Joins a hyphen wrap between two adjacent fields: `left` ends with an attached dash and `right`
 * has at least two words, the first not starting with a dash. The first word of `right` moves to
 * `left` (no space, dash kept as read). Otherwise both are returned unchanged.
 */
function joinPair(left: string | undefined, right: string | undefined): Pair {
  if (!left || !right || !endsWithAttachedDash(left)) return [left, right];
  const words = right.trim().split(/\s+/);
  if (words.length < 2 || DASHES.has(words[0][0])) return [left, right];
  return [left + words[0], words.slice(1).join(' ')];
}

/**
 * DISPLAY ONLY. The card reading as shown in the result screen's "On the card" list: a name (or
 * association) printed wrapped at a hyphen ("…DINI-" / "AY …") is shown joined ("…DINI-AY") and
 * the next field without the continuation word.
 *
 * Never use this on the send path (`parseCardText` / `toPrintedCard` / the `verifyPass` request)
 * or for the stored `ScanResult.cardRead`: joining in the reading sent to the server changed
 * verdicts for other cards. The server's `compareCard` already re-splits words at the record's
 * boundaries, so the raw reading gives the correct verdict.
 *
 * Limitations (accepted): a stray OCR dash attached to the end of a field ("JUAN CRUZ-" then
 * "MARKET VENDORS …") is shown as "JUAN CRUZ-MARKET" / "VENDORS …"; and only the first word of the
 * next field is moved ("SANTOS-" / "REYES CRUZ …" shows "SANTOS-REYES" / "CRUZ …"). Either can
 * only make the displayed text wrong, never the verdict or the stored / sent reading.
 *
 * Pure: returns a new object and never mutates `values`; other fields are copied as-is.
 */
export function displayCardRead<T extends PrintedCard>(values: T): T {
  const [fullName, association1] = joinPair(values.fullName, values.associationName);
  const [associationName, businessType] = joinPair(association1, values.businessType);
  const shown: T = { ...values };
  if (fullName !== values.fullName) shown.fullName = fullName;
  if (associationName !== values.associationName) shown.associationName = associationName;
  if (businessType !== values.businessType) shown.businessType = businessType;
  return shown;
}
