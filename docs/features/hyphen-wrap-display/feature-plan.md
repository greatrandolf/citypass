# Feature plan: hyphen-wrap-display

- **Date:** 2026-11-30
- **App:** CityPass scanner (`citypass/`, Expo SDK 58). All paths below are relative to `citypass/`.
- **Builds on:** `printed-id-match` (card OCR, `CardChecks` "On the card" list with owner values for matched rows).

## Request
A card that prints a vendor name wrapped at a hyphen ("…DINI-" / "AY" / association / business type) shows the phone's raw split on the result screen ("…DINI-" / "AY PLAZA … ASSOCIATION"). Show the name with its hyphen continuation joined ("…DINI-AY") and the association without it. **Display only**: what is sent to the server must not change.

## Hard constraint
Three reviews failed when the join was done in the reading sent to the server (`parseCardText` → `toPrintedCard` → `verifyPass`): it changed server verdicts for other cards. So:
- `src/utils/card-ocr.ts` is **not edited** (stays at its Nov 28 version). `parseCardText` / `toPrintedCard` output is byte-for-byte unchanged; a test pins it for the reported card shape.
- `ScannerScreen`, `use-pass-check.ts`, `scans.ts`, `scans.firebase.ts` are not edited; `ScanResult.cardRead` keeps the raw reading.
- No backend change (`citypass-backend/functions/src/lib/printed-card.ts` `compareCard` already re-splits words at the record's boundaries and returns correct verdicts for "DINI-" / "AY").

## Open questions
- None blocking. Accepted limitation (document in code): a stray OCR dash *attached* to the end of a field (e.g. "JUAN CRUZ-" followed by "MARKET VENDORS …") makes the display show "JUAN CRUZ-MARKET" / "VENDORS …". Only the displayed read text can be wrong; the verdict and the stored/sent reading are unaffected.
- Accepted limitation: only the first word of the next field is moved. A hyphen wrap whose continuation line has several words ("SANTOS-" / "REYES CRUZ") shows "SANTOS-REYES" / "CRUZ …". The phone has no line boundaries left at this point (`splitDetails` joins lines with spaces), so one word is the narrowest safe rule.

## Architecture notes (from the code)
- Data flow: `ScannerScreen` → `parseCardText(lines)` → `toPrintedCard(reading)` → `check(qr, card)` (`use-pass-check.ts`) → `scanService.verifyQr` → `toScanResult(dto, 'qr', id, card)` stores a copy as `result.cardRead` (in-memory scan history only, never sent back) → `ScanResultScreen` passes `values={result.cardRead}` to `<CardChecks variant="compare">` (only for `id-mismatch` with a vendor). `cardRead` is not shown anywhere else.
- `CardChecks.valueOf` already shows the owner's record value for **matched** name / association / business type; otherwise it shows `values[field]`, or "Not read". The accessibility label is built from the same `value`.
- **The display transform belongs in `CardChecks`**, applied to `values` before `valueOf`: the stored `cardRead` stays raw, and the matched-row owner behaviour is untouched.
- Reuses: `PrintedCard` type (`@/services`), existing `CardChecks` test harness (`AppProviders`).
- New: `src/utils/card-read-display.ts` (pure helper) and its tests. Kept out of `card-ocr.ts` so nothing on the send path can import it by accident.
- No Expo / React Native API is added or changed (pure TS + existing `Text`/`View`), so no versioned-docs dependency.

## Display rule (`displayCardRead(values)`)
Signature: `displayCardRead<T extends PrintedCard>(values: T): T`. Pure; returns a new object, never mutates the input; fields other than `fullName` / `associationName` / `businessType` are copied as-is.

Applied to two adjacent pairs, in order: (name, association), then (association, business type) on the result of the first.

For a pair (`left`, `right`), join only when **all** hold:
1. Both are non-empty strings.
2. `left` ends with a dash **attached** to a preceding non-space, non-dash character: last char in `- ‐ ‑ ‒ – —` (U+002D, U+2010, U+2011, U+2012, U+2013, U+2014) and the char before it is neither whitespace nor a dash. ("DINI-" yes; "DINI -", "DINI --", "-" no.)
3. `right` (split on whitespace) has **at least two** words, so it is never emptied.
4. The first word of `right` does not start with a dash.

Then: `left` = `left` + first word of `right` (no space; the dash is kept exactly as read), `right` = the remaining words joined by single spaces. Otherwise both are returned unchanged.

## Affected areas
- Screens: `ScanResultScreen` — no code change (it already passes `cardRead`).
- Components: `src/screens/scanner/ScanResult/CardChecks/CardChecks.tsx` — derive `const shown = values ? displayCardRead(values) : undefined` and use `shown` in `valueOf`; update the `values` prop doc comment ("raw reading; shown through `displayCardRead`").
- Utils: new `src/utils/card-read-display.ts`.
- Hooks / services / types: none.
- Navigation: none. APIs / backend: none.

## Dependencies and risks
- Packages: none. Native / dev build needed: no.
- Risks:
  - Accidental use on the send path would repeat the reverted regression → helper in its own file; AC checks it is imported only by `CardChecks` and its tests; pinned `toPrintedCard(parseCardText(...))` test.
  - Stray attached dash → wrong displayed text only (documented above and in the helper's doc comment).
  - Mixed statuses (name mismatch, association match): name row shows the joined read value, association row shows the owner value — consistent with existing behaviour.
  - Must not disturb other uncommitted reviewed work: bundled ML Kit plugin, Viewfinder, `CARD_OCR_FAILED_MESSAGE`, manual-entry removal, CardChecks owner values. Only the files listed below may change.

## Implementation steps
1. Add `src/utils/card-read-display.ts` with `displayCardRead` per the rule above, a doc comment stating it is display-only (never used by `parseCardText` / `toPrintedCard` / the request) and the stray-dash limitation. Add `src/utils/__tests__/card-read-display.test.ts` (synthetic data, header says "no real vendor data"):
   - reported shape: `{ fullName: 'JUANITO REYES DELA-', associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION', businessType: 'DRY GOODS' }` → `'JUANITO REYES DELA-CRUZ'` / `'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION'` / `'DRY GOODS'`;
   - each dash variant (`-`, U+2010, U+2011, U+2012, U+2013, U+2014) joins and keeps that dash;
   - association → business type pair (`'… VEN-'` + `'DORS DRY GOODS'`);
   - no-hyphen card returned deep-equal to input;
   - spaced stray dash (`'JUAN CRUZ -'`) and double dash not joined;
   - single-word next field (`associationName: 'CRUZ'`) not joined (never emptied); missing/null next field unchanged;
   - next field starting with a dash not joined;
   - input not mutated (`Object.freeze` input); `vendorId` / `expiryDate` copied unchanged.
2. Add the send-path pin test to `src/utils/__tests__/card-ocr.test.ts` (new `it` only; existing tests untouched): synthetic OCR blocks for the reported layout (ID line, `'JUANITO REYES DELA-'`, `'CRUZ'`, `'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION'`, `'DRY GOODS'`, issuer + `… Mayor`, `Valid Until: …`) → `expect(toPrintedCard(parseCardText(blocks))).toStrictEqual({ vendorId, fullName: 'JUANITO REYES DELA-', associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION', businessType: 'DRY GOODS', expiryDate })`. Use the block grouping that produces this split with the current code (verify by running the test against the unmodified `card-ocr.ts`).
3. In `CardChecks.tsx`, apply `displayCardRead` to `values` before `valueOf` (one line plus import and doc comment). No other behaviour change.
4. Extend `CardChecks/__tests__/CardChecks.test.tsx` with a `describe` for the hyphen wrap (synthetic data):
   - name + association mismatch → texts `'JUANITO REYES DELA-CRUZ'` and `'SAMPLE PUBLIC MARKET VENDORS ASSOCIATION'` on screen; `'JUANITO REYES DELA-'` and `'CRUZ SAMPLE …'` absent; labels `'Name: Does not match, read as JUANITO REYES DELA-CRUZ'`, `'Association: Does not match, read as SAMPLE PUBLIC MARKET VENDORS ASSOCIATION'`;
   - name mismatch + association match → name row joined read value, association row owner value (no "read as");
   - the `values` object passed in is unchanged after render.
   Existing tests stay as they are and pass.
5. Run gates from `citypass/`: `npx tsc --noEmit`, `npx expo lint --max-warnings 0`, `npx jest` (baseline 309/309; expect 309 + new tests, 0 failing).

## Acceptance criteria
- AC1: Given an `id-mismatch` result whose `cardRead` is `fullName 'JUANITO REYES DELA-'`, `associationName 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION'`, `businessType 'DRY GOODS'` and name + association checks are `mismatch`, when the result screen renders, then "On the card" shows Name `JUANITO REYES DELA-CRUZ` and Association `SAMPLE PUBLIC MARKET VENDORS ASSOCIATION`, and neither raw value is on screen.
- AC2: Given AC1's reading, the rows' accessibility labels are `Name: Does not match, read as JUANITO REYES DELA-CRUZ` and `Association: Does not match, read as SAMPLE PUBLIC MARKET VENDORS ASSOCIATION` (labels follow the displayed text).
- AC3: Given a matched name / association / business type with an owner, then the row shows the owner's record value exactly as before (existing CardChecks tests pass unchanged).
- AC4: Given the reported card layout as synthetic OCR blocks, `toPrintedCard(parseCardText(blocks))` strictly equals `{ vendorId, fullName: 'JUANITO REYES DELA-', associationName: 'CRUZ SAMPLE PUBLIC MARKET VENDORS ASSOCIATION', businessType: 'DRY GOODS', expiryDate }` (send path unchanged, no join).
- AC5: `src/utils/card-ocr.ts`, `ScannerScreen.tsx`, `use-pass-check.ts`, `scans.ts`, `scans.firebase.ts` and everything under `citypass-backend/` are not modified by this feature.
- AC6: `displayCardRead` is imported only by `CardChecks.tsx` and its own test file (grep `card-read-display` in `src/`).
- AC7: `displayCardRead` joins for each of `-` ‐ ‑ ‒ – — when the dash is attached, keeping the dash character as read.
- AC8: `displayCardRead` applies the same rule between association and business type (`'… VEN-'` + `'DORS DRY GOODS'` → `'… VEN-DORS'` + `'DRY GOODS'`).
- AC9: A reading with no trailing dash is returned deep-equal to the input.
- AC10: A spaced or double dash (`'JUAN CRUZ -'`, `'JUAN CRUZ--'`) is not joined.
- AC11: The next field is never emptied: a single-word or missing next field is left unchanged.
- AC12: `displayCardRead` does not mutate its input (frozen input works) and copies `vendorId` / `expiryDate` unchanged; `result.cardRead` still holds the raw reading after the result screen renders.
- AC13: The helper's doc comment states it is display-only and that a stray attached dash can only make the displayed text wrong, never the verdict.
- AC14: All new test files / blocks use synthetic data and say "no real vendor data".
- AC15: `npx tsc --noEmit` and `npx expo lint --max-warnings 0` pass with 0 errors/warnings; `npx jest` passes with 0 failures and at least 309 + the new tests.
- AC16: The other uncommitted reviewed work (bundled ML Kit plugin, Viewfinder, `CARD_OCR_FAILED_MESSAGE`, manual-entry removal, CardChecks owner values) is intact: only the files below change.

## Expected changed files
- `src/utils/card-read-display.ts` (new)
- `src/utils/__tests__/card-read-display.test.ts` (new)
- `src/utils/__tests__/card-ocr.test.ts` (one added test)
- `src/screens/scanner/ScanResult/CardChecks/CardChecks.tsx`
- `src/screens/scanner/ScanResult/CardChecks/__tests__/CardChecks.test.tsx`
- `docs/features/hyphen-wrap-display/feature-plan.md` (this plan)
