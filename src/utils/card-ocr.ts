/**
 * Reads the front of a printed CityPass ID card from on-device OCR lines (`expo-text-extractor`).
 * Pure, so every rule is unit tested with synthetic line arrays. The server compares the result
 * with the QR owner's record; nothing here decides validity.
 *
 * Card front (portal `IdCard`): header lines, `ID NO: <vendorId>`, NAME, association (may wrap onto
 * two lines), business type, issuer name and title, `Valid Until: Mmm DD, YYYY`, and the QR.
 * `expo-text-extractor` on Android returns ML Kit text blocks; see `splitDetails` for how the
 * lines are assigned to fields.
 *
 * Photo box: a card printed without a vendor photo shows the vendor's initials there instead (the
 * portal's `initialsOf`, at most 2 letters, e.g. "JJ" for "JOEL JELMANI"). ML Kit can return that
 * box as its own block anywhere around the details, so an initials-shaped line is dropped when it
 * equals the initials of the printed name, and takes the name slot when it is the first
 * detail but matches nothing (the name itself was not read in this photo). See `dropPhotoInitials`.
 *
 * `OCR_DIGIT_SWAPS` / `normalizeOcrVendorId` mirror `citypass-backend/functions/src/lib/printed-card.ts`
 * (kept as a copy: no cross-folder imports). Change both together.
 */
import type { PrintedCard } from '@/services/scans';

import { isVendorIdFormat } from './vendor-id';

/** What was read from the card; null = not read. */
export type CardReading = {
  vendorId: string | null;
  fullName: string | null;
  associationName: string | null;
  businessType: string | null;
  /** `YYYY-MM-DD`. */
  expiryDate: string | null;
};

/** OCR confusions fixed inside the digit groups of a Vendor ID only (after upper-casing). */
export const OCR_DIGIT_SWAPS: Readonly<Record<string, string>> = { O: '0', I: '1', L: '1', '|': '1', S: '5', B: '8' };

const DIGIT_GROUP = /^[0-9OIL|SB]{4}$/;

/**
 * Normalizes a Vendor ID read from a card: trim, upper case, remove spaces around dashes, and in
 * the year/sequence groups only, swap O→0, I/l/|→1, S→5, B→8. Does not validate.
 */
export function normalizeOcrVendorId(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s*-\s*/g, '-');
  const parts = compact.split('-');
  if (parts.length !== 4 || parts[0] !== 'CEB' || parts[1] !== 'VND') return compact;
  const fix = (group: string) =>
    DIGIT_GROUP.test(group) ? group.replace(/[OIL|SB]/g, (c) => OCR_DIGIT_SWAPS[c] ?? c) : group;
  return `CEB-VND-${fix(parts[2])}-${fix(parts[3])}`;
}

/** A Vendor ID somewhere in a line, tolerating spaces around dashes and OCR digit swaps. */
const VENDOR_ID_IN_TEXT = /CEB\s*-\s*VND\s*-\s*([0-9OIL|SB]{4})\s*-\s*([0-9OIL|SB]{4})(?![0-9A-Z])/;

/** The well-formed Vendor ID in `line`, or null. */
export function findVendorId(line: string): string | null {
  const match = VENDOR_ID_IN_TEXT.exec(line.toUpperCase());
  if (!match) return null;
  const id = normalizeOcrVendorId(`CEB-VND-${match[1]}-${match[2]}`);
  return isVendorIdFormat(id) ? id : null;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** OCR in the card's monospace footer often reads l/i as 1 or |, e.g. "Va1id Unti1". */
const VALID_UNTIL_LABEL = /V\s*A\s*[L1I|]\s*[I1L|]\s*D\s*U\s*N\s*T\s*[I1L|]\s*[L1I|]/;
const VALID_UNTIL = new RegExp(
  `${VALID_UNTIL_LABEL.source}\\s*[:;.]?\\s*([A-Z]{3})[A-Z]*\\.?\\s*([0-9OIL|SB]{1,2})\\s*[,.]?\\s*([0-9OIL|SB]{4})`,
);
const DATE_ONLY = /^[A-Z]{3}[A-Z]*\.?\s*[0-9OIL|SB]{1,2}\s*[,.]?\s*[0-9OIL|SB]{4}$/;
/** The card footer's issuer title line; the issuer's name is printed right above it. */
const MAYOR = /\bMAY[O0]R\b/;

/** Digits read by OCR, with the same letter→digit swaps as the Vendor ID. */
function ocrNumber(value: string): number {
  return Number(value.replace(/[OIL|SB]/g, (c) => OCR_DIGIT_SWAPS[c] ?? c));
}

/** `Valid Until: Nov 24, 2027` (anywhere in the text, also split over lines) → `2027-11-24`, or null. */
export function parseValidUntil(text: string): string | null {
  const match = VALID_UNTIL.exec(text.toUpperCase());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1]) + 1;
  const day = ocrNumber(match[2]);
  const year = ocrNumber(match[3]);
  if (month < 1 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The words of the issuer printed above "… Mayor" (portal `ID_CARD_ISSUER`), after `issuerWord`. */
const ISSUER_WORDS: ReadonlySet<string> = new Set(['NESTOR', 'DIONSON', 'ARCHIVAI']);

/** Upper case with OCR slips folded: 0→O, and 1, |, L, I all → I. */
function issuerWord(word: string): string {
  return word.toUpperCase().replace(/0/g, 'O').replace(/[1|L]/g, 'I');
}

/**
 * True when `line` is the issuer's name, "Nestor Dionson Archival": at least 2 of its 3 words, in
 * any case and with OCR O/0 and I/1/l/| slips. Used only for the line right above "… Mayor"; a
 * vendor name, association or business type with one of these surnames is a real detail.
 */
function isIssuerLine(line: string): boolean {
  const words = new Set(line.split(/[^A-Za-z0-9|]+/).filter(Boolean).map(issuerWord));
  return [...ISSUER_WORDS].filter((w) => words.has(w)).length >= 2;
}

/** Fixed card text that is never a vendor detail (header, seal, issuer title, labels). */
const FIXED_TEXT = [
  VALID_UNTIL_LABEL,
  /\bID\s*NO\b/,
  /CITY\s*PASS/,
  /CITY\s*HALL/,
  /ACCREDITATION/,
  MAYOR,
  /REPUBLIC/,
  /PHILIPPINES/,
  /^CEBU(\s+CITY)?$/,
  /^CP1\./,
];

function isFixedText(line: string): boolean {
  const upper = line.toUpperCase();
  return FIXED_TEXT.some((re) => re.test(upper)) || DATE_ONLY.test(upper) || findVendorId(upper) !== null;
}

/** Fewer than two letters: OCR noise from the photo, seal or QR. */
function isNoise(line: string): boolean {
  return (line.match(/[A-Za-z]/g) ?? []).length < 2;
}

/** One OCR line and the ML Kit text block it came from. */
type BlockLine = { text: string; block: number };

function cleanLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

/** Splits OCR blocks into trimmed, non-empty lines with single spaces. */
export function toLines(blocks: readonly string[]): string[] {
  return toBlockLines(blocks).map((l) => l.text);
}

function toBlockLines(blocks: readonly string[]): BlockLine[] {
  return blocks.flatMap((block, index) =>
    block
      .split(/\r?\n/)
      .map(cleanLine)
      .filter(Boolean)
      .map((text) => ({ text, block: index })),
  );
}

/**
 * Splits the detail lines into name / association / business type. The card prints them in that
 * order: the name (large type, may wrap), the association (often wraps onto two lines) and the
 * business type (one short line). ML Kit's block grouping is not reliable for the last two: a
 * wrapped association's tail can land in the business type's block ("ASSOCIATION" + "QA TEST").
 * So: name = the first block's lines; business type = the last line; association = every line in
 * between. If the first block also swallowed the association (too few lines left), only its first
 * line is the name. A wrapped name's second line can still land in the association's block
 * ("MARIA VICTORIA F." + "GALLARDO OSMENA …"): OCR returns no font size or position to tell them
 * apart, so the server's `compareCard` (citypass-backend/functions/src/lib/printed-card.ts)
 * re-splits the three fields' words at the record's boundaries. Keep the words in card order.
 */
function splitDetails(lines: readonly BlockLine[]): [string | null, string | null, string | null] {
  if (lines.length === 0) return [null, null, null];
  const nameCount = nameLineCount(lines);
  const name = lines.slice(0, nameCount).map((l) => l.text).join(' ');
  return [name, ...splitAfterName(lines.slice(nameCount).map((l) => l.text))];
}

/** How many of the detail lines `splitDetails` takes as the name (0 for no lines). */
function nameLineCount(lines: readonly BlockLine[]): number {
  if (lines.length === 0) return 0;
  let nameCount = 1;
  while (nameCount < lines.length && lines[nameCount].block === lines[0].block) nameCount += 1;
  if (nameCount > 1 && lines.length - nameCount < 2) nameCount = 1;
  return nameCount;
}

/** The lines after the name: association = every line but the last; business type = the last line. */
function splitAfterName(rest: readonly string[]): [string | null, string | null] {
  if (rest.length === 0) return [null, null];
  if (rest.length === 1) return [rest[0], null];
  return [rest.slice(0, -1).join(' '), rest[rest.length - 1]];
}

/** Exactly two capital letters, optionally spaced, optionally with a trailing `.` or `,` ("JJ", "J J", "JJ."). */
const INITIALS_SHAPED = /^[A-Z]\s?[A-Z][.,]?$/;

export function isInitialsShaped(line: string): boolean {
  return INITIALS_SHAPED.test(line.trim());
}

/**
 * The photo-box placeholder the portal prints for `text`: the first character of the first word
 * plus the first character of the last word, upper case. Local copy of the portal's `initialsOf`
 * (citypass-portal/packages/ui/src/InitialsAvatar/InitialsAvatar.tsx; the printable card in
 * `id-card-html.ts` uses the same rule). No cross-folder imports; change both together. The
 * Verifier's own `initialsOf` is not used: it handles commas, the printed card does not.
 */
export function placeholderInitials(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

function initialsLetters(line: string): string {
  return line.replace(/[^A-Z]/g, '');
}

/**
 * Generational name suffixes. An initials-shaped line with these letters is never dropped after the
 * name's first line (only the 2-letter ones can be initials-shaped: JR, SR, II, IV, VI). Before the
 * name it can only be the photo box: no suffix is printed before the name.
 */
const GENERATIONAL_SUFFIXES: ReadonlySet<string> = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V', 'VI']);

/** A printed name wraps onto at most this many OCR lines when the photo box comes before it. */
const MAX_NAME_LINES = 2;

/**
 * True when `letters` equal the placeholder initials of a run of detail lines that could be the
 * printed name. The name is printed first, so a run always starts at the name's first line
 * (`nameStart`: the first other detail line that is not initials-shaped) and never spans the
 * association or business type:
 * - candidate before the name (photo box read first): the name's first 1–2 lines (it may wrap,
 *   also across ML Kit blocks);
 * - candidate after the name's first line: prefixes of the name's own ML Kit block that end before
 *   the candidate. A suffix such as "JR" therefore never matches a run like "JUAN … RICE".
 */
function matchesNameRun(letters: string, details: readonly BlockLine[], index: number): boolean {
  const nameStart = details.findIndex((l, i) => i !== index && !isInitialsShaped(l.text));
  if (nameStart < 0) return false;
  // After the name, "JR" may be the photo box of "JUAN REYES" or the suffix of "JUAN REYES JR": only
  // the server knows the record, so a generational suffix is kept there (`stripRecordInitials`).
  if (index > nameStart && GENERATIONAL_SUFFIXES.has(letters)) return false;
  const run: string[] = [];
  if (index < nameStart) {
    for (let i = nameStart; i < details.length && run.length < MAX_NAME_LINES; i += 1) {
      run.push(details[i].text);
      if (placeholderInitials(run.join(' ')) === letters) return true;
    }
    return false;
  }
  const block = details[nameStart].block;
  for (let i = nameStart; i < index && details[i].block === block; i += 1) {
    run.push(details[i].text);
    if (placeholderInitials(run.join(' ')) === letters) return true;
  }
  return false;
}

/**
 * Removes the photo-box initials from the detail lines (fixed text and noise already removed).
 * - R1: an initials-shaped line equal to the initials of the printed name (see `matchesNameRun`:
 *   only runs starting at the name, never spanning the association or business type) is dropped,
 *   wherever it sits (a wrapped name still gives its full-name initials).
 * - R2: if the first remaining line is initials-shaped but matches nothing, it is the placeholder
 *   of a name not read in this photo: `nameMissing` is true and the line is removed.
 * An unmatched initials-shaped line anywhere else ("JR", "IV", a 2-letter business type) is kept,
 * and so is a generational suffix (JR, SR, II, IV, VI) anywhere after the name's first line, even
 * when it equals the name's initials: the server's `stripRecordInitials` removes it when the
 * record's name lacks it (it was the photo box), and keeps it when it is the real suffix.
 * A real 2-letter business type equal to the name's own initials is dropped: it is then sent as
 * not read, which the server marks `unread`, never `mismatch` (fails safe).
 */
function dropPhotoInitials(details: readonly BlockLine[]): { lines: BlockLine[]; nameMissing: boolean } {
  const lines = details.filter(
    (line, index) => !isInitialsShaped(line.text) || !matchesNameRun(initialsLetters(line.text), details, index),
  );
  if (lines.length > 0 && isInitialsShaped(lines[0].text)) return { lines: lines.slice(1), nameMissing: true };
  return { lines, nameMissing: false };
}

/**
 * Letters left out of the case count: "l" (OCR's usual reading of a capital "I", e.g. "MARlA") and
 * the "Jr" / "Sr" of a generational suffix, which OCR often returns in mixed case.
 */
const CASE_NEUTRAL = /\b[JS]r\b|l/g;

/**
 * True when more than half of the line's letters are lower case: not card text. The card prints the
 * NAME and the business type in upper case (portal `cardName`, `cardBusinessType`), so such a line is
 * other text in the camera view, e.g. the portal's account menu ("dolfsupreme", "Super Admin") on a
 * monitor showing the card preview. An occasional lower-case OCR slip in upper-case text stays below
 * the threshold.
 */
function isMostlyLowerCase(line: string): boolean {
  const letters = line.replace(CASE_NEUTRAL, '').match(/\p{L}/gu) ?? [];
  const lower = letters.filter((c) => /\p{Ll}/u.test(c)).length;
  return letters.length > 0 && lower / letters.length > 0.5;
}

/**
 * Puts back the mostly lower-case lines that are the association. The portal prints the association
 * as stored (not upper-cased), so a mixed-case association is real card text. It is recognised only
 * where nothing else can be: after the mostly lower-case lines were dropped, exactly one line is
 * left after the name (the business type), and the dropped lines sit between the name (or, when the
 * name was not read, the first upper-case line: the photo initials) and that business type. Anywhere
 * else (before the name, after the business type, or next to an upper-case association) they are
 * not card text. The name is the first line, or its whole ML Kit block when that leaves exactly the
 * business type: a 2-line name read as one block ("MARIA VICTORIA F." + "GALLARDO"), which
 * `nameLineCount` alone takes as a 1-line name once the association's lines are gone.
 * Known limits: other screen text read exactly in the association's slot is kept there (the
 * association then mismatches, as it did before). A 2-line name read as two separate blocks looks
 * like a name plus an upper-case association, so a mixed-case association after it is not put back.
 */
function restoreMixedCaseAssociation(
  candidates: readonly BlockLine[],
  lines: readonly BlockLine[],
  nameMissing: boolean,
): BlockLine[] {
  const nameBlockCount = lines.filter((l) => l.block === lines[0].block).length;
  const nameCount = nameMissing
    ? 0
    : nameBlockCount > 1 && lines.length - nameBlockCount === 1
      ? nameBlockCount
      : nameLineCount(lines);
  if (lines.length - nameCount !== 1) return [...lines];
  const type = lines[lines.length - 1];
  const from = nameMissing
    ? candidates.findIndex((l) => !isMostlyLowerCase(l.text))
    : candidates.indexOf(lines[nameCount - 1]);
  const between = candidates.slice(from + 1, candidates.indexOf(type)).filter((l) => isMostlyLowerCase(l.text));
  return [...lines.slice(0, -1), ...between, type];
}

/**
 * Parses OCR output (ML Kit text blocks) into the card fields.
 * - Vendor ID: the first line with `ID NO` and an ID, else any line with an ID.
 * - Name / association / business type: the lines after the ID up to the footer (the issuer name
 *   above "… Mayor", or "Valid Until"), without fixed card text, noise, mostly lower-case lines
 *   (`isMostlyLowerCase`; a mixed-case association is put back by `restoreMixedCaseAssociation`)
 *   and the photo-box initials (`dropPhotoInitials`); see `splitDetails`.
 * - Valid until: `Valid Until: Mmm DD, YYYY`, tolerating OCR l/1 and O/0 swaps.
 */
export function parseCardText(blocks: readonly string[]): CardReading {
  const all = toBlockLines(blocks);
  const lines = all.map((l) => l.text);
  const idNoIndex = lines.findIndex((l) => /\bID\s*NO\b/i.test(l) && findVendorId(l) !== null);
  const idIndex = idNoIndex >= 0 ? idNoIndex : lines.findIndex((l) => findVendorId(l) !== null);
  // "ID NO:" and the ID may be read as two lines; the details start after whichever comes last.
  const labelIndex = lines.findIndex((l) => /\bID\s*NO\b/i.test(l));
  const anchor = Math.max(idIndex, labelIndex);

  let after = all.slice(anchor + 1);
  const footer = after.findIndex((l) => MAYOR.test(l.text.toUpperCase()) || VALID_UNTIL_LABEL.test(l.text.toUpperCase()));
  if (footer >= 0) {
    // The issuer's name is printed right above the "… Mayor" title: never a vendor detail. Only that
    // line is dropped, and only when it is the issuer (mostly lower case, or `isIssuerLine`: 2 of its
    // 3 words): OCR may read the issuer after "… Mayor", join it to that line or miss it, and the line
    // above is then the business type ("KEYCHAIN", "ARCHIVAL PRINTS"), which must stay. The issuer's
    // surnames are not fixed text elsewhere: a vendor may share them (verifier-business-type-before-mayor).
    const isMayor = MAYOR.test(after[footer].text.toUpperCase());
    const above = isMayor && footer > 0 ? after[footer - 1].text : null;
    const aboveIsIssuer = above !== null && (isMostlyLowerCase(above) || isIssuerLine(above));
    after = after.slice(0, aboveIsIssuer ? footer - 1 : footer);
  }
  const candidates = after.filter((l) => !isFixedText(l.text) && !isNoise(l.text));
  const upperCase = dropPhotoInitials(candidates.filter((l) => !isMostlyLowerCase(l.text)));
  const { nameMissing } = upperCase;
  const details = restoreMixedCaseAssociation(candidates, upperCase.lines, nameMissing);
  const [fullName, associationName, businessType] = nameMissing
    ? [null, ...splitAfterName(details.map((l) => l.text))]
    : splitDetails(details);

  return {
    vendorId: idIndex >= 0 ? findVendorId(lines[idIndex]) : null,
    fullName: fit(fullName),
    associationName: fit(associationName),
    businessType: fit(businessType),
    expiryDate: parseValidUntil(lines.join(' ')),
  };
}

/** The server rejects a printed text field longer than this (`invalid-argument`). */
export const MAX_CARD_FIELD_LENGTH = 200;

/** A detail read longer than the server limit is not a real card line: treat it as not read. */
function fit(value: string | null | undefined): string | null {
  return value != null && value.length <= MAX_CARD_FIELD_LENGTH ? value : null;
}

/** Check is allowed once the Vendor ID and the name were read. */
export function isReadingComplete(reading: CardReading): boolean {
  return reading.vendorId !== null && reading.fullName !== null;
}

/** The request body for the server: the Vendor ID plus every field that was read. Null without an ID. */
export function toPrintedCard(reading: CardReading): PrintedCard | null {
  if (reading.vendorId === null) return null;
  const card: PrintedCard = { vendorId: reading.vendorId };
  const fullName = fit(reading.fullName);
  const associationName = fit(reading.associationName);
  const businessType = fit(reading.businessType);
  if (fullName !== null) card.fullName = fullName;
  if (associationName !== null) card.associationName = associationName;
  if (businessType !== null) card.businessType = businessType;
  if (reading.expiryDate !== null) card.expiryDate = reading.expiryDate;
  return card;
}
