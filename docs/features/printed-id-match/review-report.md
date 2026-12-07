PASS

# Review report: printed-id-match (re-review after fix cycles 1 and 2)

- Date: 2026-11-26
- Reviewer: acceptance-reviewer (read-only; every check below was run by the reviewer this cycle)
- History: pre-amendment review cycle 1 PASS (typed printed ID, AC1-AC10). Amendment A review PASS (22:13; minor D2/D3 raised). Release review NOT READY (D2/D3 not re-reviewed; real contact number). Fix cycle 1 (D1-D3) and fix cycle 2 (D4 + phone sweep). This report replaces the 22:13 report.
- Scope of this cycle: D2/D3 source changes, the cycle 2 data replacements, and one change not in any report (`citypass/src/services/text-recognition.ts`, see defect 1).

Verdict: PASS

## Criteria

| ID | Criterion | Status | Evidence (this cycle) |
|---|---|---|---|
| AC1 | Typed printed-ID step (now the fallback) | MET | `ScannerScreen.tsx:149-155` passes a string, so `use-pass-check.ts:58` keeps the ID hint for typed checks. `ScannerScreen.test.tsx` passes, including the typed-step pill assertion |
| AC1a | Capture step: guide, Capture, Cancel; Cancel resumes | MET | `Viewfinder.tsx:135-136` capture still shows `CARD_GUIDE_TEXT` (plan text). `ScannerScreen.tsx:220`. `CardCapture.test.tsx:196-207` and the earlier capture tests pass |
| AC1b | OCR -> "Read from card" panel; Check gated on ID + name; Retake; photo deleted | MET | `card-ocr.ts:117-119,125-130`: a detail line over 200 chars becomes "Not read" in place, so other fields keep their positions and Check stays disabled if the name is over-long (`isReadingComplete`). `Viewfinder.tsx:137-138` review pill text. `text-recognition.ts:52-60` still deletes the photo in `finally`. Tests: `card-ocr.test.ts:155-186`, `CardCapture.test.tsx:170-194`, `text-recognition.test.ts:70-116` pass |
| AC1c | OCR unsupported / 2 failed reads -> typed step | MET | `text-recognition.ts:21-39`: a missing native module gives unsupported without throwing. `text-recognition.web.ts` unchanged. `CardCapture.test.tsx` "typed fallback (AC1c)" and `text-recognition.test.ts:107-125` pass |
| AC2 | Matching printed ID gives today's result | MET | Backend unchanged by the fixes; `printed-id.test.ts`, `printed-card.test.ts` pass (unit 196/196) |
| AC3 | Different ID on registered QR -> "Unregistered ID Card" + owner row | MET | Unit + emulator + `ScanResultScreen.test.tsx` pass |
| AC3a | Differing card fields -> id-mismatch with field list; matching -> "Card details match" | MET | `printed-card.test.ts`, emulator `callables.test.ts`, `CardCapture.test.tsx` pass |
| AC4 | Vendor profile, scanner-safe fields, back, empty state | MET | VendorProfile files unchanged; tests pass |
| AC5 | Non-CityPass QR -> Failed / Unverified QR Code, no printed step | MET | `ScannerScreen.tsx:89` (no printed arg); tests pass |
| AC6 | One scan doc per check with printedId; malformed printedId rejected, no doc | MET | Emulator suite 306/306 |
| AC6a | Doc stores printedId + fieldChecks; oversize/invalid rejected, no doc | MET | Backend limit `verify-pass.ts:79` (`raw.length > PRINTED_TEXT_MAX`) matches the app's `MAX_CARD_FIELD_LENGTH = 200` and `.length` check (`card-ocr.ts:125-130`), so the app no longer sends a field the server rejects. Emulator tests pass |
| AC7 | recordScanAction: reported on id-mismatch; Report offered | MET | Unchanged; emulator suite passes |
| AC8 | Manual entry unchanged | MET | `use-pass-check.ts:48` (`lookupId` path unchanged); manual tests pass |
| AC9 | All tests, tsc, lint, backend lint/build pass | MET | See Checks |
| AC10 | Synthetic data only | MET | Reviewer's own regex sweep (`(\+?63\|0)[ .-]*[89]NN[ .-]*NNN[ .-]*NNN(N)` over citypass, citypass-backend, citypass-portal, docs; excluding node_modules, lib, dist, .expo, .emulator-data, .git, android, ios, *.xlsx): every hit has middle group `000` except the two `expo.icon/icon.json:14` float literals (false positives). No BUVPA.xlsx was opened, so this is a format check, not a check against the source sheet |
| AC11 | Parser + matcher tests | MET | `card-ocr.test.ts` (now incl. the 200/201-char boundary), `printed-card.test.ts` pass |

## Fix verification

- **D2 (OCR field over 200 chars):** correct and minimal. `fit()` is applied in `parseCardText` (by index, so it does not shift fields) and again in `toPrintedCard` (defence in depth). `CARD_CHECK_INVALID_MESSAGE` is shown only when `printed` is an object (card read). `toPrintedCard` returning null is guarded at `ScannerScreen.tsx:132`, so `typeof null === 'object'` cannot occur. `errors.ts` unchanged. Tests cover the boundary (200 kept, 201 dropped), not-sent, and the message swap.
- **D3 (Viewfinder pill):** correct and minimal. New optional `reviewing` prop (defaults false, so other callers are unaffected), exported `VIEWFINDER_REVIEW_TEXT` through `index.ts`, `ScannerScreen.tsx:221` sets it only in the review step. Order cardGuide -> reviewing -> paused -> idle. Capture keeps the plan text. Test at `CardCapture.test.tsx:196-207`.
- **Cycle 2 data sweep (spot-checked):** intent kept.
  - `citypass-portal/src/utils/__tests__/validation.test.ts`: `normalizePhone('0917-000 5003') -> '09170005003'` and `toVendorDetails` give the same digits. Invalid cases keep their defect: `0817...` (wrong prefix), `+63817...`, and `0917000500` (9-digit subscriber part).
  - `citypass-backend/functions/test/unit/validation.test.ts:27,73,74,85,96,136`: same pattern. `+63917000500` is still too short, and `prepareVendor` expects `09170005003` from `0917 000 5003`.
  - `citypass-portal/jest/fixtures/association-workbook.ts:74-101` <-> `xls-import.web.test.ts:70-71`: fixture `0920 000 3001` / `0920 -000 - 3002` still normalize to the asserted `09200003001` / `09200003002`. The short `0918-000-103` is kept as an invalid-length case.
  - `VendorRegistrationScreen.test.tsx:193-221,449-476`: input `0917 000 5005` -> payload `09170005005`. `09180005007` -> card shows `0918-000-5007`. Consistent.
  - Non-test source: `citypass-portal/src/utils/vendor-search.ts:73` is a comment only. Lines 74-75 (logic) are unchanged. `ui-ux/vendor-management/code.html:329` is a mockup value. No other non-test source file has a cycle-2 mtime.

## Checks (run by reviewer this cycle)

| Check | Command (cwd) | Exit | Result |
|---|---|---|---|
| Scanner typecheck | `npx tsc --noEmit` (citypass) | 0 | clean |
| Scanner lint | `npx expo lint` (citypass) | 0 | clean |
| Scanner tests | `npx jest` (citypass) | 0 | 27 suites / 301 tests passed (4 runs; see defect 3) |
| Portal tests | `npx jest` (citypass-portal) | 0 | 44 suites / 407 tests passed (3 runs; "worker failed to exit gracefully" warning only) |
| Portal typecheck | `npx tsc --noEmit` (citypass-portal) | 0 | clean |
| Backend lint | `npm run lint` (citypass-backend/functions) | 0 | clean |
| Backend unit | `npm test` | 0 | 10 files / 196 tests passed |
| Backend build | `npm run build` | 0 | clean |
| Backend emulator | `npm run test:emulator` | 0 | 12 files / 306 tests passed. All `firebase.test.json` ports (19099, 18080, 19150, 19199, 15001, 14400, 14500, 19299, 19499) were free first. Dev emulators (4000/4400/5001/8080/9099/9199) were listening before and after and were not touched. `qr-public-key.dev.pem` hash unchanged |

## Defects

None at critical or major severity.

1. [minor, traceability] `citypass/src/services/text-recognition.ts:7-60` and `src/services/__tests__/text-recognition.test.ts` were modified at 22:42, after fix-report.md (22:40), and no report mentions them. An Android dev build also ran at 22:44. The change replaces the `expo-text-extractor` JS import with `requireOptionalNativeModule('ExpoTextExtractor')` and calls the native `extractTextFromImage(uri.replace('file://', ''))` directly. The reviewer checked it against `node_modules/expo-text-extractor` 2.0.0: same native module name (`android/.../ExpoTextExtractorModule.kt:15`, `ios/ExpoTextExtractorModule.swift:6`) and the same `file://` stripping as the package wrapper (`src/index.ts`). `requireOptionalNativeModule` is exported by `expo` 58. The `finally` photo deletion is kept, and a new test covers a build without the module. Autolinking still includes the package through `package.json`. The change is correct, tested and in scope (AC1b/AC1c). Expected fix: whoever made it adds a short entry to fix-report.md, and the release reviewer includes it.
2. [minor, product decision, carried] A renewed vendor with the old card gets "Unregistered ID Card", not the stale "mismatch" result. This follows the plan's decision order.
3. [minor, observation] One `npx jest` run each in citypass and citypass-portal exited 1 while the backend unit suite ran in parallel on the same machine. The failing test was not captured. Four sequential scanner runs and three portal runs all exited 0. This may be a timing-sensitive test under CPU load. It is not blocking, but worth watching in CI.
4. [minor, carried] `VendorProfileScreen.tsx:79-80` renders for any history scan with a vendor, with no badge unless the status is `id-mismatch`.

## Scope

- Changed after the 22:13 review: the fix-report files (D2/D3 scanner files and tests; cycle 2 test, fixture, doc, comment and mockup files), plus `citypass/src/services/text-recognition.ts` and its test (defect 1; in plan scope, not reported).
- Generated, not hand edits: `citypass/expo-env.d.ts` (Expo CLI), `citypass/android/**` build outputs (CNG and Gradle, from the 22:44 dev build), `citypass-backend/functions/qr-public-key.dev.pem` (rewritten by `qr:keygen --if-missing`, hash unchanged).

## Open items (not blocking)

- Real capture -> OCR -> review on a device is still not verified (mobile testing deferred). The 22:44 Android build suggests a dev build was just rebuilt. That makes device testing possible.
