# Fix report: printed-id-match, fix cycle 1

Inputs: feature-plan.md, review-report.md, release-report.md. Scope: the three defects the orchestrator listed. Nothing else was changed. Nothing is committed or deployed. No edits under `citypass/android` or `citypass/ios`. The running dev emulators were left alone. The test emulator suite ran only after its ports were confirmed free.

## D1 - BLOCKER (AC10): real contact number in test data

Status: FIXED
Root cause: The association-import fixtures copied a vendor's real mobile number from the source spreadsheet, in its dashed form ("0XXX - XXX - XXXX") and its digits-only form. This feature edits `callables.test.ts`, so merging it would commit them. In this report the value is called "the real contact number" and is not written out.
Reproduced: yes. A repo-wide regex grep caught every format: with or without spaces, dashes or dots, and the leading `0`, `63` or `+63` forms. It excluded node_modules, lib, .emulator-data, .git and *.xlsx. It found 10 occurrences in 5 files, exactly the listed locations. No BUVPA.xlsx file was opened.
Change: dashed form -> `0917 - 000 - 0000`, digits form -> `09170000000`. Each location uses only one number, so the tests' intent is unchanged: the spaced input still normalizes to the digits value, and no test needed two distinct numbers.
Files changed:
- `citypass-backend/functions/test/emulator/callables.test.ts` (lines 321, 363)
- `citypass-backend/functions/test/unit/validation.test.ts` (lines 97, 177, 178)
- `citypass-backend/functions/test/unit/callable-logic.test.ts` (lines 52, 66)
- `citypass-portal/src/utils/__tests__/association-sheet.test.ts` (line 34)
- `citypass-portal/docs/features/association-import/feature-plan.md` (line 45, two occurrences)
Regression check: the same grep after the change finds 0 files. The affected suites still pass (backend unit, backend emulator, portal association-sheet).

## D2 - [minor] OCR field over 200 chars rejected with a typed-ID message

Status: FIXED
Root cause: `parseCardText` and `toPrintedCard` (`citypass/src/utils/card-ocr.ts`) passed any OCR detail line through without checking its length. The server rejects printed text fields over 200 chars with `invalid-argument`. `toScanError` maps that to `ScanError('invalid-id')`, and `usePassCheck` showed its message, "Enter an ID like CEB-VND-2026-0418.", even when the details came from a photo.
Reproduced: yes. Before the fix, the new tests failed: a 201-char association line appeared as read and was sent, and an `invalid-id` after a card check showed the typed-ID hint.
Change:
- `citypass/src/utils/card-ocr.ts`: new `MAX_CARD_FIELD_LENGTH = 200` and a `fit()` helper. `parseCardText` treats a name, association or business-type line over 200 chars as not read. The review panel then shows "Not read", and the other fields keep their positions. `toPrintedCard` also never sends such a field. A 200-char value is still accepted.
- `citypass/src/hooks/use-pass-check.ts`: new `CARD_CHECK_INVALID_MESSAGE = "Couldn't read the card. Retake the photo."`. When a check with card details (`printed` is an object) fails `invalid-id`, this message shows instead of the typed-ID hint. Typed-ID and manual checks keep their current message. `errors.ts` is unchanged.
Regression tests:
- `citypass/src/utils/__tests__/card-ocr.test.ts`, "fields over the server limit (200 chars) are treated as not read" (3 tests: parse drops a 201-char line without shifting the other fields, 200 chars is kept, toPrintedCard drops over-long fields). Before the fix: 2 failed (the boundary test passed, as expected). After: pass.
- `citypass/src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx`, "card check rejected as invalid (review defect 1)" (2 tests: over-long line shown as Not read and not sent; invalid-argument after a photo read shows the card message, not "Enter an ID like..."). Before the fix: both failed on behaviour, confirmed with literal strings ("Unable to find ... Not read", "Unable to find ... Couldn't read the card. Retake the photo."). After: pass.
Side effects checked: the only callers of `parseCardText` and `toPrintedCard` are in `ScannerScreen.tsx`. `usePassCheck` is used only by `ScannerScreen`. The typed step passes a string, so it still shows the ID hint (the existing ScannerScreen suite passes).

## D3 - [nit] Viewfinder pill says "enter the printed ID" during card review

Status: FIXED (review step). Capture step: NOT REPRODUCED, left as is.
Root cause: `Viewfinder` knew only `cardGuide` (capture) and `paused`. In the review step `paused` is true and `cardGuide` is false, so the pill fell through to the typed-step text.
Capture step: the pill already shows the plan's capture text, "Hold the front of the ID card inside the frame" (`CARD_GUIDE_TEXT`, feature-plan.md section 2 "Capture step", existing test at CardCapture.test.tsx:71). It never showed "enter the printed ID". The orchestrator suggested "QR scanned · capture the ID card", but using it would replace text the plan requires, so I kept the plan text. If the product owner still wants that label, it needs a plan change.
Change:
- `citypass/src/screens/scanner/Scanner/Viewfinder/Viewfinder.tsx`: new optional prop `reviewing` and exported `VIEWFINDER_REVIEW_TEXT = 'QR scanned · check what was read'`. The label is capture -> `CARD_GUIDE_TEXT`, review -> `VIEWFINDER_REVIEW_TEXT`, typed -> "QR scanned · enter the printed ID" (unchanged), idle -> unchanged.
- `citypass/src/screens/scanner/Scanner/Viewfinder/index.ts`: exports `VIEWFINDER_REVIEW_TEXT`.
- `citypass/src/screens/scanner/Scanner/ScannerScreen.tsx`: passes `reviewing={pendingQr !== null && step === 'review'}`.
Regression test: `CardCapture.test.tsx`, "viewfinder label per step (review defect 3)". It checks that capture shows the guide text, that review shows "QR scanned · check what was read", and that neither step shows "enter the printed ID". Before the fix: failed ("Unable to find ... QR scanned · check what was read"). After: pass. The typed-step assertion at ScannerScreen.test.tsx:249 is unchanged and passes.

## Checks (run in this cycle)

| Check | Command | Exit | Result |
|---|---|---|---|
| Backend lint | `npm run lint` (citypass-backend/functions) | 0 | clean |
| Backend unit | `npm test` | 0 | 10 files / 196 tests passed |
| Backend emulator | `npm run test:emulator` (firebase.test.json ports 19099/18080/19150/19199/15001/14400/14500/19299/19499 all free before running) | 0 | 12 files / 306 tests passed |
| Backend build | `npm run build` | 0 | tsc clean |
| Scanner typecheck | `npx tsc --noEmit` (citypass) | 0 | clean |
| Scanner lint | `npx expo lint` (citypass) | 0 | clean |
| Scanner tests | `npx jest` (citypass) | 0 | 27 suites / 301 tests passed (5 new) |
| Portal association-sheet | `npx jest src/utils/__tests__/association-sheet.test.ts` | 0 | 9 tests passed |
| Portal full suite | `npx jest` (citypass-portal) | 0 | 44 suites / 407 tests passed |
| Portal typecheck | `npx tsc --noEmit` (citypass-portal) | 0 | clean |

New regressions: none.

## Cycle 2

Inputs: release-report.md (re-review after cycle 1), the orchestrator's cycle 2 instructions. Nothing committed or deployed. No edits under android/ios. Dev emulators left running. No BUVPA.xlsx file was opened. Original values are not written here; they are described only by file:line and format.

### D4 - BLOCKER (AC10): real contact number in association-import feature-plan

Status: FIXED
Root cause: the contact-format example list in the association-import plan copied a real number from the source sheet, in its dashed no-space form. The cycle 1 sweep only looked for the one number it already knew about.
Reproduced: yes. `citypass-portal/docs/features/association-import/feature-plan.md:12` held a dashed no-space (`0XXX-XXX-XXXX`) value that was not synthetic.
Change: replaced it with `0917-000-0001`. That keeps the format and stays distinct from the `0917 - 000 - 0000` example on the same line.

### Defensive sweep

Method: a regex script over citypass, citypass-backend, citypass-portal and docs. It excluded node_modules, lib, dist, .expo, .emulator-data, .git, android, ios and *.xlsx. Patterns: `(\+?63|0)9\d{2}[\s.\-]*\d{3}[\s.\-]*\d{4}`, then a wider `(\+?63|0)[\s.\-]*[89]\d{2}[\s.\-]*\d{3}[\s.\-]*\d{3,4}`. The wider one also catches `+63 9..` with a separator after the country code, and the invalid-format test variants built from the same digits (`08..` prefix, 9-digit subscriber part). A value counted as synthetic if its middle group is `000`. All other matches were replaced.

Replacement rule: rewrite each digit in place. Separators, length, trunk (`0`/`+63`) and prefix (`917`/`918`/`919`/`920`/`817`) are unchanged. The middle group becomes `000`, and each distinct original subscriber number gets its own distinct last group (`5001`-`5007`, `1001`, `103`, `200N`, `300N`, `500`, `1234`). The same original appears in different formats and files (input vs normalized expectation, fixture vs import assertion, valid vs invalid variant). It maps to the same synthetic digits everywhere, so normalization, distinctness and rejection tests keep their meaning. None of the new values collide with synthetic values already in the repo. The one exception to keeping the prefix is D4, which uses the suggested `0917-000-0001`.

Files and lines changed (49 values on 48 lines):
- `citypass-portal/docs/features/association-import/feature-plan.md:12` (D4)
- `citypass-backend/functions/test/emulator/callables.test.ts:181, 879`
- `citypass-backend/functions/test/emulator/helpers.ts:150, 172`
- `citypass-backend/functions/test/unit/callable-logic.test.ts:24, 161, 226`
- `citypass-backend/functions/test/unit/update-vendor.test.ts:24, 81, 86`
- `citypass-backend/functions/test/unit/validation.test.ts:27, 73, 74, 85, 96, 136`
- `citypass-portal/jest/fixtures/association-workbook.ts:74, 76, 85, 86, 89, 97, 98, 99, 101`
- `citypass-portal/src/hooks/__tests__/use-vendor-form.test.ts:26, 41`
- `citypass-portal/src/screens/vendors/VendorRegistration/__tests__/VendorRegistrationScreen.test.tsx:193, 203, 212, 221, 449, 452, 476`
- `citypass-portal/src/services/__tests__/xls-import.web.test.ts:70, 71`
- `citypass-portal/src/utils/__tests__/validation.test.ts:18, 59 (2 values), 67, 97, 98, 99, 109, 121, 123`
- `citypass-portal/src/utils/vendor-search.ts:73` (code comment only: the example number and the two matching fragments on that line)
- `citypass-portal/ui-ux/vendor-management/code.html:329` (mockup input value)

Not changed: `citypass/assets/expo.icon/icon.json:14` and `citypass-portal/assets/expo.icon/icon.json:14` (false positive: a float literal). Source regexes and placeholders that are already synthetic. Partial digit fragments (not full numbers) in `vendor-search.ts:37` and `vendor-search.test.ts:41`, which test query tokenizing.

Regression check: after the change, the sweep finds no non-synthetic values. The only remaining flags are the icon.json floats and short invalid-length values whose middle group is already `000`, all confirmed by inspection. This is a data-only fix, so the sweep itself is the regression check. Every suite that uses the changed values passes below.

### Checks (run in cycle 2)

| Check | Command | Exit | Result |
|---|---|---|---|
| Backend lint | `npm run lint` (citypass-backend/functions) | 0 | clean |
| Backend unit | `npm test` | 0 | 10 files / 196 tests passed |
| Backend emulator | `npm run test:emulator` (firebase.test.json ports 19099/18080/19199/15001/14400/14500/19299/19499, plus 19150, all free before running) | 0 | 12 files / 306 tests passed |
| Scanner tests | `npx jest` (citypass) | 0 | 27 suites / 301 tests passed |
| Portal full suite | `npx jest` (citypass-portal) | 0 | 44 suites / 407 tests passed |
| Portal typecheck | `npx tsc --noEmit` (citypass-portal) | 0 | clean |
| Portal lint | `npx expo lint` (citypass-portal) | 0 | clean |

New regressions: none. Still open from the release report (not in scope for this specialist): the D2/D3 source fixes need re-review by acceptance-reviewer, then release-reviewer.

## Cycle 3 (user-reported, 2026-11-26): "Cannot find native module 'ExpoTextExtractor'"

- **Symptom:** on the phone's development build (made before `expo-text-extractor` was added), scanning a QR showed the dev error overlay `Cannot find native module 'ExpoTextExtractor'` instead of falling back quietly to the typed ID step.
- **Root cause:** `text-recognition.ts` lazily `require`d the package inside `try/catch`. The package's entry calls `requireNativeModule('ExpoTextExtractor')`, which throws while the module loads; the error was caught, but React Native's dev error reporting still surfaced it.
- **Fix:** `citypass/src/services/text-recognition.ts` no longer loads the package JS. It looks the native module up with `requireOptionalNativeModule('ExpoTextExtractor')` from `expo` (returns null, never throws, when the build lacks it) and calls `isSupported` / `extractTextFromImage(uri.replace('file://',''))` directly, exactly what the package's 2.0.0 wrapper does. Photo deletion in `finally` is unchanged.
- **Regression test:** `src/services/__tests__/text-recognition.test.ts` mocks `expo`'s `requireOptionalNativeModule`; a build without the module reports unsupported without throwing, rejects reads, still deletes the photo, and the package entry (mocked to throw and flag itself) is never loaded. The native call receives the `file://`-stripped path.
- **Native build:** the Android development build was rebuilt (`npm run android -- --port 8083`, 22:44) and installed on the test phone; the APK contains the ML Kit text-recognition components. No hand edits under `android/`.
- **Checks:** citypass `npx tsc --noEmit` clean, `npx expo lint` clean, `npx jest` 27 suites / 301 tests passed.
- **Not verified:** OCR of a real printed card on the device.
