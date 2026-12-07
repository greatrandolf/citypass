# Feature plan: remove-manual-entry

App: CityPass Verifier (`citypass/`, Expo SDK 58). All paths are relative to `citypass/`.

## Request
"Please remove the manual vendor ID entry." The Scanner becomes QR-first: scan the QR, then the app photographs and reads the card on its own. The standalone "Verify Printed ID" box (`ManualEntryCard`: type a Vendor ID, then `check('manual', id)` calls `lookupPass`) goes away.

**Scope decision (orchestrator):** remove only the standalone manual Vendor ID entry and the wiring that becomes dead because of it. **Keep** the in-flow fallback after a QR scan: `PrintedIdCard`, `onTypeInstead`, `step === 'typed'`, "Type the printed ID instead", and the typed step on web where OCR is not supported. The backend callable `lookupPass` stays as it is (out of scope).

**Baseline:** the uncommitted bug fix in this folder stays as it is: `plugins/with-bundled-text-recognition.js`, Viewfinder `onBarcodeScanned` always set, `CARD_OCR_FAILED_MESSAGE`, and the updated tests (jest 317/317). This plan removes the `ManualEntryCard` block that the fix restored and does not touch anything else from the fix.

## Open questions
- **Q1 Keep the typed fallback after a QR scan?** Default: **keep** (`PrintedIdCard`, "Type the printed ID instead", the typed step on web). If the user wants it gone too, that is a separate change. It would leave web with no way to finish a CityPass check.
- **Q2 Web or no camera.** Without manual entry, a device with no camera (or with the camera blocked) cannot check anything. Default: accept this and show a message that says what to do (AC5). Should an officer on a desktop browser with no camera have some other path? Default: no.
- **Q3 Rendering for `method: 'manual'`.** History is kept in memory only (`use-scan-history.tsx`), so the app can no longer create manual results. Default: keep the display branches (`scan-status.ts` manual wording, "Manual ID entry", "Unverified Vendor ID", `ScanMethod = 'qr' | 'manual'`). They are cheap, the backend still writes `method: "manual"` scans, and the pure unit tests cover them. Remove them later if the user asks.

## Architecture notes
- Reuses: `ScannerScreen`, `Viewfinder` (and its `testID="viewfinder"`), `PrintedIdCard`, `CardCapture`, `usePassCheck`, `jest/scan-flow.ts` (`scanCard`, `scanQr`, `enterPrintedId`).
- New: no new files except this plan. One new `testID="scanner-screen"` on the `ScannerScreen` root `View`, used by the dark-mode tests.
- Expo APIs: none are added or changed. The work removes code and changes copy. No versioned-docs lookup is needed, and the expo-camera and OCR wiring stays as it is.

## Affected areas
- Screens: `src/screens/scanner/Scanner/ScannerScreen.tsx`. Remove the `ManualEntryCard` import and render, remove `onManual`, change the `checking === 'qr'` / `'manual'` comparisons, update the doc comment, and add the root testID.
- Components: delete `src/screens/scanner/Scanner/ManualEntryCard/` (`ManualEntryCard.tsx`, `index.ts`, `styles.ts`). Change the `CAMERA_MESSAGES` copy in `Viewfinder/Viewfinder.tsx`.
- Hooks: in `src/hooks/use-pass-check.ts`, the `lookupId` branch is dead. Simplify to `check(value, printed?)` (always `verifyQr`) and `checking: boolean`. Update the JSDoc ("shared by camera scans and manual ID entry").
- Services / types:
  - `src/services/scans.ts`: remove `lookupId` from `ScanService` and fix the header comment. **Keep** `ScanMethod` and `ScanResult.method`.
  - `src/services/scans.firebase.ts`: remove `lookupId` and the `lookupPass` mention in the header comment.
  - `src/services/firebase/dto.ts`: remove `LookupPassDto` and the `lookupPass` entry of `CallableContract`. The app no longer calls it; the backend keeps it.
- Test fakes: `jest/fakes/scans.ts`. Remove `lookupId` and `__calls.lookupId`, and update the comments. Keep `lookupStatus`, which `ownerStatusOf` still uses.
- Navigation: none. APIs: none (backend untouched).
- Docs: add "Superseded" notes to `docs/features/scanner-core/feature-plan.md` (AC6 Manual entry, the line-83 no-camera copy, and the manual-entry layout bullets) and to `docs/features/printed-id-match/feature-plan.md` (line 12 and AC8). Leave the dated reports (`review-report.md`, `ui-test-report.md`, `fix-report.md`, `release-report.md`) as they are; they are history.

## Dependencies and risks
- Packages: none added or removed. Native / dev build needed: **no**. This is JS only, and the config plugin from the bug fix stays.
- Risk, dead types: removing `lookupId` and `lookupPass` from the contract must not break `callables.ts` generics. Run `npx tsc --noEmit` after each step.
- Risk, test markers: 6 suites wait for `'Verify Printed ID'` to know the Scanner has loaded. They need a marker that shows in every camera state (loading, ask, denied, unavailable, error). Use `findByTestId('viewfinder')`, which is always rendered. Do not use `'CityPass Verifier'`, because it is also the Account subtitle. Do not use the `camera` testID, because it is missing in non-ready states.
- Risk, the banner: keep the `!pendingQr && error` banner. Network errors for a non-CityPass QR still show it.
- Risk, web or no camera: there is no check path left (Q2). The copy has to say so plainly.
- Risk, coverage: the two ScanResult screen tests that reach a manual result can no longer reach one through the UI. The manual display rules stay covered by `src/utils/__tests__/scan-status.test.ts` (manual wording, `checksumRow('valid','manual')`, `unverifiedContent(..., 'manual')`) and by `toScanResult(..., 'manual', ...)` in `scans.firebase.test.ts`.
- Never use `it.skip`, `describe.skip`, `.only` or `xit`. Every test that is touched is either rewritten to use the QR path or deleted because it only tested manual entry.

## Implementation steps
1. **Scanner UI.** In `ScannerScreen.tsx`:
   - Remove the `ManualEntryCard` import, the `{pendingQr ? null : <ManualEntryCard …/>}` block and `onManual`.
   - Add `testID="scanner-screen"` to the root `View`.
   - Update the doc comment so it no longer mentions manual entry.
   - Delete the `ManualEntryCard/` folder.
2. **Hook.** In `use-pass-check.ts`, change to `check(value, printed?)` (always `scanService.verifyQr`) and `checking: boolean`, and update the JSDoc. Update the `ScannerScreen` call sites: `checking={checking}` for `PrintedIdCard` and `CardCapture`, and `checking={checking && !pendingQr}` for `Viewfinder`. Remove the `ScanMethod` import from the hook if nothing else in it uses it.
3. **Services and fakes.** Remove `lookupId` from `ScanService` (`scans.ts`), from `createFirebaseScanService` (`scans.firebase.ts`) and from `jest/fakes/scans.ts` (the method, `__calls.lookupId` and its reset). Remove `LookupPassDto` and `CallableContract.lookupPass` from `dto.ts`. Fix the comments that mention typed lookup. Keep `ScanMethod` and the display code for `'manual'`.
4. **Camera copy.** Change `CAMERA_MESSAGES` in `Viewfinder.tsx` to:
   - `unavailable`: `"No camera found. Use a phone or computer with a camera to scan the ID's QR code."`
   - `deniedNative`: `"Camera access is off. Turn it on in Settings to scan QR codes."`
   - `deniedWeb`: `"Camera access is blocked. Allow the camera in your browser's site settings, then reload the page."`
   - Leave `loading`, `ask` and `error` as they are.
5. **Tests: use the new Scanner marker.** Replace `findByText('Verify Printed ID')` / `queryByText('Verify Printed ID')` with `findByTestId('viewfinder')` / `queryByTestId('viewfinder')` in these places:
   - `src/navigations/__tests__/auth-guard.test.tsx` (5 places)
   - `src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx:89`
   - `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx:62`
   - `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx:222`
   - `openScanner()` in `src/screens/scanner/Scanner/__tests__/ScannerScreen.test.tsx`
6. **Tests: dark mode.** In `src/navigations/__tests__/dark-mode.test.tsx`, wait for `viewfinder`. Then assert `getByTestId('scanner-screen')` has `backgroundColor: Colors.dark.surface` in dark mode and `Colors.light.surface` in light mode (the live OS switch included). This replaces the `manual-entry` assertions.
7. **Tests: ScannerScreen.**
   - Layout test: rename it, drop the "Scan the QR code or enter…" / `Vendor ID` / `Check` assertions, and add `queryByText('Verify Printed ID')` → null and `queryByLabelText('Vendor ID')` → null.
   - No-camera test: expect `CAMERA_MESSAGES.unavailable` (the new copy) and assert the text has no "Vendor ID".
   - Denied (native) test: assert the exact `CAMERA_MESSAGES.deniedNative` text.
   - Line 249: change it to `queryByTestId('scanner-screen')`-scoped `queryByText('Verify Printed ID')` → null. That is still valid: no standalone entry is shown.
   - Line 291 ("Cancel / Scan again"): replace with `expect(screen.queryByTestId('printed-id-step')).toBeNull()` plus the existing camera assertions.
   - Delete `describe('manual entry (AC6)')`. All 6 of its tests only tested manual entry, and the typed-ID validation is already covered under `printed-ID step`.
8. **Tests: ScanResult and service.**
   - In `ScanResultScreen.test.tsx`, delete the `typed()` helper and its 2 tests ("valid manual lookup…" and "not-registered manual lookup…"). The unit tests in `scan-status.test.ts` already cover the same rules.
   - In `scans.firebase.test.ts`, delete the "lookupId calls lookupPass…" test and drop the `lookupId` line from the error-mapping test. Keep the `verifyQr` and `recordAction` lines.
   - Leave `toScanResult` tests that pass `'manual'` as they are.
9. **Docs.** Add a one-line "Superseded by `remove-manual-entry`" note to `docs/features/scanner-core/feature-plan.md` (at AC6, the no-camera copy line and the manual-entry layout bullets) and to `docs/features/printed-id-match/feature-plan.md` (line 12 and AC8). Do not edit the reports.
10. **Gates** (from `citypass/`): `npx tsc --noEmit`, `npx expo lint` (0 errors, 0 warnings), full `npx jest` (all suites green, none skipped).

## Acceptance criteria
1. **AC1** Given a signed-in inspector on the Scanner with no QR pending, when the screen renders in any camera state (loading, ask, ready, denied, unavailable, error), then neither "Verify Printed ID", "Scan the QR code or enter the Vendor ID printed on the card." nor a field labelled "Vendor ID" is shown.
2. **AC2** Given the Scanner, when a CityPass QR is scanned on a device that supports OCR, then the card is photographed, read and checked automatically (`verifyQr` with the card details), and the result opens. This is unchanged from the baseline.
3. **AC3** Given a CityPass QR was scanned, when OCR fails 3 times and the inspector presses "Type the printed ID instead", or when OCR is not supported (web), then `PrintedIdCard` ("Enter the Vendor ID printed on the card", field "Printed Vendor ID") is shown and Check calls `verifyQr(qr, typedId)`. This is unchanged (Q1 default).
4. **AC4** Given "Cancel / Scan again" on either printed-card step, when it is pressed, then the step closes, the camera resumes (`onBarcodeScanned` is still a function), and no manual entry box appears.
5. **AC5** Given no camera, when the Scanner renders, then it shows exactly "No camera found. Use a phone or computer with a camera to scan the ID's QR code." Given the camera is denied, then native shows exactly "Camera access is off. Turn it on in Settings to scan QR codes." and web shows exactly "Camera access is blocked. Allow the camera in your browser's site settings, then reload the page." No `CAMERA_MESSAGES` value contains "Vendor ID below" or "enter the Vendor ID".
6. **AC6** Code rule: the folder `src/screens/scanner/Scanner/ManualEntryCard/` does not exist, and `grep -rn "ManualEntryCard\|onManual\|lookupId\|LookupPassDto\|'manual-entry'" src jest` returns nothing.
7. **AC7** Code rule: `usePassCheck().check` calls only `scanService.verifyQr`. `ScanService` has no `lookupId`, and `CallableContract` has no `lookupPass` entry. `citypass-backend/` has no changes.
8. **AC8** Code rule: `ScanMethod` is still `'qr' | 'manual'`, and the `scan-status.ts` manual branches ("Vendor ID matches an active Cebu City record.", "Manual ID entry", "Unverified Vendor ID") remain and are covered by passing tests in `src/utils/__tests__/scan-status.test.ts`.
9. **AC9** Given a non-CityPass QR and a network failure, when it is scanned, then the error banner (`scan-error`) shows with no QR pending and can be dismissed. This is unchanged.
10. **AC10** Given dark mode, when the Scanner renders, then `scanner-screen` has `backgroundColor` `Colors.dark.surface` and switches live with the OS setting. The header stays navy.
11. **AC11** Code rule: the 6 suites (`dark-mode`, `auth-guard`, `CardCapture`, `ScanHistoryScreen`, `ScannerScreen`, `ScanResultScreen`) no longer wait on "Verify Printed ID". Every removed test is one of the 9 manual-only tests named in steps 7 and 8. No `.skip`, `.only` or `xit` is added anywhere.
12. **AC12** Code rule: the baseline bug fix is intact. `plugins/with-bundled-text-recognition.js` and its `app.json` plugin entry are unchanged, `CARD_OCR_FAILED_MESSAGE` is still exported and used, and the camera always gets an `onBarcodeScanned` handler.
13. **AC13** `docs/features/scanner-core/feature-plan.md` and `docs/features/printed-id-match/feature-plan.md` mark their manual-entry parts as superseded by `remove-manual-entry`. The dated reports are unchanged.
14. **AC14** Gates from `citypass/`: `npx tsc --noEmit` exits 0, `npx expo lint` reports 0 errors and 0 warnings, and full `npx jest` passes every suite with none skipped.

## Expected changed files
- `src/screens/scanner/Scanner/ScannerScreen.tsx`
- `src/screens/scanner/Scanner/ManualEntryCard/ManualEntryCard.tsx` (deleted)
- `src/screens/scanner/Scanner/ManualEntryCard/index.ts` (deleted)
- `src/screens/scanner/Scanner/ManualEntryCard/styles.ts` (deleted)
- `src/screens/scanner/Scanner/Viewfinder/Viewfinder.tsx`
- `src/hooks/use-pass-check.ts`
- `src/services/scans.ts`
- `src/services/scans.firebase.ts`
- `src/services/firebase/dto.ts`
- `jest/fakes/scans.ts`
- `src/navigations/__tests__/auth-guard.test.tsx`
- `src/navigations/__tests__/dark-mode.test.tsx`
- `src/screens/scanner/Scanner/__tests__/ScannerScreen.test.tsx`
- `src/screens/scanner/Scanner/__tests__/CardCapture.test.tsx`
- `src/screens/scanner/ScanHistory/__tests__/ScanHistoryScreen.test.tsx`
- `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx`
- `src/services/__tests__/scans.firebase.test.ts`
- `docs/features/scanner-core/feature-plan.md` (superseded notes only)
- `docs/features/printed-id-match/feature-plan.md` (superseded notes only)
- `docs/features/remove-manual-entry/feature-plan.md` (this plan)

Not expected to change: `citypass-backend/**`, `plugins/**`, `app.json`, `PrintedIdCard/**`, `CardCapture/**`, `src/utils/**`, `src/hooks/use-scan-history.tsx`.
