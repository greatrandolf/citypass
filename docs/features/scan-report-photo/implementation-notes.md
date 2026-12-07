# Implementation notes: scan-report-photo

- **Date:** 2026-12-01
- **Plan:** `feature-plan.md` (Parts 1 and 2), with **Amendment A1**: the photo goes base64 in `recordScanAction`, there is no client Storage upload, and `scan-reports/**` is closed to client writes.
- **Open-question defaults used:** the last auto photo is kept for the typed fallback, and one parallel photo is taken for a non-CityPass QR on native. Storage retention and cleanup are a follow-up.

## New native module: a new EAS build is required

`expo-image-manipulator ~58.0.16` was installed with `npx expo install` (it has no config plugin, so `app.json` did not change). The API was checked against the installed type definitions (`node_modules/expo-image-manipulator/build/*.d.ts`):
- `ImageManipulator.manipulate(uri, { maxWidth, maxHeight })`
- `.resize({ width } | { height })`
- `.renderAsync()`, which returns an `ImageRef`
- `ImageRef.saveAsync({ base64: true, compress: 0.7, format: 'jpeg' })`, which returns `{ uri, base64 }`

The module is looked up with `requireOptionalNativeModule('ExpoImageManipulator')`, and the package entry is never imported. On an older APK without the module, a report with a photo fails as `photo-rejected` and the app offers "Report without photo". It does not crash.

**A new EAS preview APK is needed** before the photo can be sent. `android/` and `ios/` were not edited.

## Files

### Backend (`citypass-backend/`)
- `storage.rules`: adds `isAdmin()`. Under `scan-reports/**`, `read` needs the `admin` claim and `write` is always `false`. There is no `firestore.get`.
- `README.md`: documents the `recordScanAction` `reportPhoto` field, the `reportPhotoPath` field and the Storage rules.
- `functions/src/lib/config.ts`: adds `SCAN_REPORT_PREFIX`, `REPORT_PHOTO_MAX_BYTES` (2 MB) and `reportPhotoPath(scanId, requestId)`, which gives `scan-reports/{scanId}/<requestId>.jpg`. Fix cycle 1 (D4) replaced the fixed `card.jpg` name and removed `REPORT_PHOTO_FILE`.
- `functions/src/lib/types.ts`: adds `ScanDoc.reportPhotoPath?` and `ScanActionDto.reportPhoto?`.
- `functions/src/lib/printed-card.ts`: adds `recordInitials()` and `stripRecordInitials()`, which `compareCard` runs before `textStatuses`. This is the server mirror of the app rule.
- `functions/src/scans/record-scan-action.ts`:
  - `reportPhoto` parsing: a shape error, or `reportPhoto` with a non-`reported` action, gives `invalid-argument`.
  - `decodeReportPhoto`: strict padded base64, 1 byte to 2 MB, and the `FF D8 FF` JPEG magic bytes. A bad photo gives `failed-precondition` with `details.reason = 'report-photo-invalid'`.
  - Order of checks: read the scan, then `assertCanRecord`, then validate the photo, then write it with the Admin SDK (`unavailable` if the write fails), then run the transaction, which re-checks and sets the action plus `reportPhotoPath`.
- Tests:
  - `functions/test/unit/printed-card.test.ts` (AC4)
  - `functions/test/unit/scanner.test.ts` (AC5 status list, parsing, decoding)
  - `functions/test/emulator/callables.test.ts` (AC13)
  - `functions/test/emulator/rules.test.ts` (AC12 under A1)

### App (`citypass/`)
- `package.json` and `package-lock.json`: `expo-image-manipulator`.
- Part 1 (OCR):
  - `src/utils/card-ocr.ts`: `isInitialsShaped`, `placeholderInitials`, `dropPhotoInitials` (rules R1 and R2), `splitAfterName`, and an updated header comment.
- Store and files:
  - `src/utils/report-photo-store.ts` (new): candidate, slot, retain/release with a deferred tick, consume, clear.
  - `src/utils/scan-status.ts`: `isReportable`.
  - `src/services/report-photo-files.ts` and `.web.ts` (new): adopt, remove, sweep.
  - `src/services/report-photos.ts` (new): the `reportPhotos` instance and `sweepReportPhotos`, exported from `src/services/index.ts`.
- Services:
  - `src/services/text-recognition.ts` and `.web.ts`: `readCardPhoto(uri, { keep })`.
  - `src/services/scans.ts`: `RecordedAction.withPhoto`, `RecordActionOptions { photoUri }`, error codes `upload` and `photo-rejected`, and `recordAction(scanId, action, options?)`.
  - `src/services/scans.firebase.ts`: `prepareReportJpeg` is injected. With a photo, the app sends `{ scanId, action, reportPhoto: { contentType: 'image/jpeg', data } }` and always calls `cleanup()`.
  - `src/services/firebase/report-jpeg.ts` and `.web.ts` (new), `src/services/firebase/index.ts`, `dto.ts`, `errors.ts` (new `toScanError` context `'action-photo'`), and `src/services/instances.ts`.
- Hooks and navigation:
  - `src/hooks/use-report-photo.ts` (new).
  - `src/hooks/use-scan-history.tsx`: `reportPhotos.clear()` when the owner changes or on unmount.
  - `src/navigations/RootNavigators/RootNavigator.tsx`: one sweep at startup.
- Screens:
  - `src/screens/scanner/Scanner/ScannerScreen.tsx`: candidate and attach for the auto run, the typed fallback, Cancel and unmount, plus the parallel photo for a non-CityPass QR on native.
  - `src/screens/scanner/ScanResult/ScanResultScreen.tsx`.
  - `ResultActions/{ResultActions.tsx,styles.ts,index.ts}`.
  - `ReportPhotoViewer/{index.ts,styles.ts,ReportPhotoViewer.tsx}` (new).
  - `packages/ui/src/Icon/icons.ts`: `photo` icon.
- Jest:
  - `jest/fakes/scans.ts`: `recordActionOptions`, `withPhoto`.
  - `jest/fakes/text-recognition.ts`: `keep`.
  - `jest/fakes/report-photo-files.ts` (new).
  - `jest.setup.tsx`: mocks report-photo-files and resets the store before each test.
- Tests:
  - `src/utils/__tests__/{card-ocr,card-read-progress,report-photo-store (new),scan-status}.test.ts`
  - `src/services/__tests__/{scans.firebase,firebase-errors,text-recognition,report-jpeg (new),report-photo-files (new)}.test.ts`
  - `Scanner/__tests__/{ScannerScreen,CardCapture}.test.tsx`
  - `ScanResult/__tests__/ScanResultScreen.test.tsx`
  - `ResultActions/__tests__/ResultActions.test.tsx` (new)
  - `ReportPhotoViewer/__tests__/ReportPhotoViewer.test.tsx` (new)
- Docs: a Related pointer in `docs/features/printed-id-match/feature-plan.md`, and this file.

## Deviations from the plan

1. **A1 replaces the Storage upload.**
   - The following are not implemented: `uploadReportPhoto`, `firebase/storage.ts` `uploadReportBytes`, the upload percentage, the "skip re-upload after the upload succeeded" flag (there is one call now), and the `firestore.get` Storage rule.
   - The busy state is "Sending report with photo…". It is shown on the button and in a polite live region.
   - The fake's `__failNextUpload` became the existing `__failNext(new ScanError('upload' | 'photo-rejected'))`.
2. **Error mapping with a photo** (`toScanError(…, 'action-photo')`):
   - `failed-precondition` with reason `report-photo-invalid` or `report-photo-missing` maps to `photo-rejected`. So does `invalid-argument`.
   - A connection, `unavailable`, `internal` or deadline failure maps to `upload`, which shows "Retry report".
   - Otherwise the mapping is unchanged (`already-recorded`, `not-found`, `not-owner`, `not-authorized`).
   - A failure in `prepareReportJpeg` (for example an old build without the module) maps to **`photo-rejected`**, not `upload`. A retry could never succeed, so the inspector gets "Report without photo" instead.
3. **Server error for a bad photo:** the reason is `report-photo-invalid` rather than `report-photo-missing`, because under A1 the server never looks up a file. The app accepts both reasons.
4. **Storage read access:** read needs the `admin` claim only. An expanded Super Admin has it, and `{ superAdmin: true }` alone is denied, which matches the existing tiers. I read A1's "admin/superAdmin custom claim" this way.
5. **Kept photo after "Report without photo":** after any successful report, including one without the photo, the local photo is deleted (`consume`), as D3 says ("until … the report is submitted").
6. **Concurrent double report with photos (resolved in fix cycle 1, D4):** each call writes its own object, `scan-reports/{scanId}/<requestId>.jpg` (random UUID), and the transaction links that object as `reportPhotoPath`, which is the source of truth. A losing call's transaction fails with already-recorded, and the call then deletes its own unlinked object (best effort), so the linked photo is always the winner's and no orphan is left. An emulator test covers this.
7. **`CardCapture.test.tsx`:** three assertions were updated for the new retention. `readCardPhoto` is now called with `{ keep: true }`, deletes go through the store, and after 3 unreadable photos the photo that had the Vendor ID is kept for the typed fallback.

## Command results (this cycle)

| Where | Command | Result |
| --- | --- | --- |
| `citypass/` | `npx jest` | 46 suites, **565 tests passed** |
| `citypass/` | `npx tsc --noEmit` | 0 errors |
| `citypass/` | `npx expo lint --no-cache` | 0 errors, 0 warnings |
| `citypass/` | `npx expo export --platform web` (to the scratchpad) | builds |
| `citypass/` | `npx expo install --check` | reports **existing** minor mismatches that this feature did not add: `expo ~58.1.0`, `@expo/ui`, `expo-file-system`, `expo-glass-effect`, `expo-image`, `expo-router`, `expo-splash-screen`, `jest-expo`. `expo-image-manipulator` is at the expected version. Not fixed here because it is out of scope. |
| `citypass-backend/functions` | `npm run lint` | pass |
| `citypass-backend/functions` | `npm run build` | pass |
| `citypass-backend/functions` | `npm test` | 17 files, **314 tests passed** |
| `citypass-backend/functions` | `npm run test:emulator` (offset ports from `firebase.test.json`; the dev emulators were not touched) | 21 files, **491 tests passed** |

Nothing was deployed or committed.

## Follow-ups
- Storage retention for `scan-reports/**`, for example a bucket lifecycle rule (open question 4).
- Viewing reports in the portal.
- On device: on the new EAS preview APK, check that the JJ card reads correctly and that a report with a photo reaches the object named by the scan doc's `reportPhotoPath` (`scan-reports/{scanId}/<requestId>.jpg`).
- `npx expo install --fix` for the existing version mismatches, in a separate change.
