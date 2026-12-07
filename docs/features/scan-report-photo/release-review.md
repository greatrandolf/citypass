RELEASE READY

# Release review: scan-report-photo

- **Date:** 2026-12-01
- **Reviewer:** release-reviewer (read-only; nothing was fixed, committed or deployed)
- **Inputs:** `feature-plan.md` (incl. Amendment A1), `implementation-notes.md`, `fix-report-cycle-1.md`, `fix-report-cycle-2.md`, `acceptance-review.md` (cycle 3: PASS). There is no `ui-test-report.md` for this feature.
- **Fix cycles used:** 2 of 3.
- **Waiver:** D2 (`npx expo install --check` drift, pre-existing) is waived by the orchestrator.

## Checks (all run by me in this cycle)

| # | Where | Command | Exit | Result |
|---|---|---|---|---|
| 1 | `citypass/` | `npx jest` | 0 | 46 suites, 580 tests passed |
| 2 | `citypass/` | `npx tsc --noEmit` | 0 | no errors |
| 3 | `citypass/` | `npx expo lint --no-cache` | 0 | no findings |
| 4 | `citypass-backend/functions` | `npm run lint` | 0 | `tsc --noEmit` + `tsconfig.dev.json` clean |
| 5 | `citypass-backend/functions` | `npm run build` | 0 | |
| 6 | `citypass-backend/functions` | `npm test` | 0 | 17 files, 322 tests passed |
| 7 | `citypass-backend/functions` | `npm run test:emulator` (`firebase.test.json`, offset ports 15001/18080/19199/19099/14400) | 0 | 21 files, 500 tests passed. Dev emulators (5001/8080/9199/9099/4000) were still listening afterwards. |
| 8 | `citypass/` | `npx expo export --platform web` (to scratchpad) | 0 | web export builds |
| 9 | `citypass/` | `npx expo install --check` | 1 | 8 pre-existing mismatches (`expo ~58.1.0`, `@expo/ui`, `expo-file-system`, `expo-glass-effect`, `expo-image`, `expo-router`, `expo-splash-screen`, `jest-expo`). `expo-image-manipulator` is not listed. **D2, waived.** |

## Release checklist

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Full test suite incl. regressions | PASS | Rows 1, 6, 7 above |
| 2 | Typecheck | PASS | Rows 2, 4 |
| 3 | Lint | PASS | Rows 3, 4 |
| 4 | Latest review verdict PASS, later fixes re-reviewed | PASS | `acceptance-review.md` cycle 3 PASS, after fix cycle 2; no fixes since |
| 5 | No open critical/major UI bugs | PASS (n/a) | No `ui-test-report.md`; UI ACs judged from component tests; device checks listed below |
| 6 | Every fix-report defect FIXED with a regression test | PASS | D1, D3-D8 fixed with tests (cycle 1/2 reports, re-verified in review cycle 3); D2 waived |
| 7 | Every AC MET | PASS | See table below |
| 8 | Diff clean | PASS | See "Diff hygiene" |
| 9 | Feature doc | PASS | `docs/features/scan-report-photo/` holds plan, notes, fix reports, review; `printed-id-match/feature-plan.md` has the Related pointer; backend `README.md` documents `reportPhoto` and `reportPhotoPath` |

## Acceptance criteria (latest review, cycle 3, confirmed by this cycle's runs)

| AC | Status |
|---|---|
| AC1 OCR JJ orders (a)-(f) | MET |
| AC2 name not read (g) | MET |
| AC3 no false drops (ICE, JR/SR/IV suffixes, unmatched TV) | MET (D1, D7 fixed) |
| AC4 server mirror | MET |
| AC5 status gating | MET |
| AC6 retention store | MET |
| AC7 scanner retention | MET (Jest) |
| AC8 result UI visibility | MET |
| AC9 report with photo (A1: base64 in callable) | MET |
| AC10 errors and retry | MET |
| AC11 viewer | MET (Jest) |
| AC12 Storage rules (A1: no client writes, admin read) | MET |
| AC13 callable | MET (per-request object path) |
| AC14 gates | MET with D2 waived; the EAS APK confirmation is a post-build device check |
| AC15 privacy | MET |

## Regression checks on existing scanner flows

All of these suites ran green in row 1:
- **scanner-core:** `ScannerScreen.test.tsx`, `camera-state.test.ts`, `scan-gate.test.ts`, `qr-payload.test.ts`, `vendor-id.test.ts`, `ScanResultScreen.test.tsx`, `VendorProfileScreen.test.tsx`, `role-routing`, `auth-guard`.
- **printed-id-match / card-read-progress:** `card-ocr.test.ts` (all pre-existing cases unchanged plus new ones), `card-read-progress.test.ts`, `CardReadProgress.test.tsx`, `CardCapture.test.tsx` (3 assertions updated for the new retention, deviation 7, reviewed), `CardChecks.test.tsx`, `card-read-display.test.ts`; backend `test/unit/printed-card.test.ts` and the `verifyPass` emulator tests ("only printedId, or no printed data, behaves as before").
- **scan history:** `ScanHistoryScreen.test.tsx`, `scan-history.test.ts`; `ScannerScreen.test.tsx` asserts no `ScanResult` in history carries a photo field.
- No Maestro flows exist for `citypass/` (no `.maestro/`), so there were no UI flows to run; device checks are below.

New regressions: none.

## Backward compatibility with APKs in the field

- **Old clients calling `recordScanAction` without `reportPhoto`:** `parseRecordScanActionRequest` returns `{ scanId, action }` when `reportPhoto` is undefined; no Storage work runs; the transaction writes `{ action, actionBy, actionAt }` only; the response has no `reportPhoto` key. Same request/response contract as before. Covered by emulator test `callables.test.ts:1182` ("without reportPhoto the report behaves as before"). Compatible.
- **Old clients sending `fullName: "JJ"` (shifted fields) to `verifyPass`:** `compareCard` now runs `stripRecordInitials` first; the old-APK shifted payload gives `match` on every field (`printed-card.test.ts:461`). The strip is derived from the QR owner's own record, skips one-word names, and skips when the initials are a real word of the record, so another vendor's name still gives `mismatch`. Compatible, and it fixes the reported bug for unupdated APKs as soon as functions are deployed.
- **Old APK binary running new JS (OTA):** not applicable unless OTA is used; the app loads `ExpoImageManipulator` with `requireOptionalNativeModule`, so a build without the module maps to `photo-rejected` and offers "Report without photo" (tested in `scans.firebase.test.ts` / `report-jpeg.test.ts`).
- **New APK against the old backend (wrong deploy order):** the old callable ignores `reportPhoto`, records the report without a photo, and the app shows the plain "Reported" label (`toRecorded` sets `withPhoto` only when `res.reportPhoto === true`). Safe but the photo is lost, so deploy the backend first.

## Deploy readiness

Order:
1. **Backend first** (from `citypass-backend/`): `firebase deploy --only functions,storage`.
   - Deploy all functions, not only `recordScanAction`: `printed-card.ts` (`compareCard`) is shared with `verifyPass`, and the JJ fix for field APKs lives there. The `predeploy` hook runs lint and build.
   - `storage.rules` must be deployed explicitly (the `npm run deploy` script deploys functions only). Order between rules and functions does not matter for safety: the Admin SDK bypasses rules, and without the new rule `scan-reports/**` is denied by default.
   - `firestore.rules` are unchanged.
2. **Then a new EAS preview APK** from `citypass/` (`npx eas-cli@latest build --profile preview --platform android`): `expo-image-manipulator ~58.0.16` is a new native module. No `app.json` change and no config plugin.
3. Users of older APKs keep working (see above); they get the JJ server fix but cannot send photos until they install the new APK.

Secrets / IAM:
- No new secrets. No cross-service Storage-rules IAM grant is needed (Amendment A1 removed `firestore.get` from `storage.rules`).
- The functions runtime service account must be able to create and delete objects in the default bucket (`citypass-29c3b.firebasestorage.app`). The default compute service account normally has this; confirm if the project has restricted default grants. A missing permission surfaces as `unavailable` "The report photo could not be saved" and leaves the scan unreported.
- Request size: a 2 MB JPEG is about 2.7 MB of base64, well inside the callable request limit.

## Unresolved issues, by severity

No critical, major or minor defects are open.

Non-blocking follow-ups:
1. **Storage retention for `scan-reports/**`** (plan open question 4): no lifecycle rule yet; photos accumulate. Orphans from concurrent losers are deleted, but best effort only.
2. **Portal viewing of report photos:** out of scope; admins must use the scan doc's `reportPhotoPath` (never build the path; it is `scan-reports/{scanId}/<requestId>.jpg`).
3. **Device checks on the new EAS APK** (not possible on this machine): JJ card on real ML Kit (and how often a real suffix comes back out of card order, the documented known limit); parallel photo for a non-CityPass QR; report photo arriving at the object named by `reportPhotoPath` with correct orientation; no image cache left with `cachePolicy="none"`; `report-photos/` and `ImageManipulator/` swept at start; viewer back button and light/dark appearance; an older APK falling back to "Report without photo". The user should complete these before rolling the APK out to inspectors.
4. **D2:** run `npx expo install --fix` in a separate change (waived here).

## Diff hygiene

- The repository has no committed baseline for `citypass/` or `citypass-backend/` (both untracked), so scope was checked by file modification times.
- Feature files match the plan's expected list plus the reviewed A1 deviations (`report-photos.ts`, `report-jpeg.test.ts`, `report-photo-files.test.ts`, `ResultActions/index.ts`, `CardCapture.test.tsx`). `firestore.rules`, `citypass-portal/` and `android/`/`ios/` are untouched.
- Files changed today but **not part of this feature**: `LoginScreen.tsx`/`styles.ts`/tests, `use-keyboard-height.ts` and test, `AppHeader.tsx`, `BrandMark.tsx` (10:42-11:02, the `login-keyboard` feature), and `app.json`/`assets/images/*` (19:54, created with the folder, before this feature's plan at 21:15). They will ship in the same APK; they are not part of this review and should have passed their own feature gates.
- `functions/qr-public-key.dev.pem` was touched by the emulator run's `qr:keygen --if-missing`; it is a dev public key, not a secret.
- No `console.log`, `debugger`, `.only`/`.skip`, commented-out code, TODO/FIXME or hardcoded secrets in the feature files. The one `console.warn` in `ScannerScreen.tsx:186` is `__DEV__`-gated, logs an error object (no photo URI) and comes from the earlier card-read work. The Firebase web config in `eas.json` is public client config and pre-existing.

## Blocking items

None.

RELEASE READY
