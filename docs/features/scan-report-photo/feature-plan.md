# Feature plan: ignore the photo-box initials in OCR, and report a failed scan with its captured photo

- **Date:** 2026-12-01
- **Request (verbatim):** "Please do not capture text from Picture like JJ. it capture the text into Name which is the name is JOEL JELMANI. And then when scanning has failed, please show a button to see the captured photo only to submit for reporting and see it what error cause use to investigate. Both, Unregistered, Unverified such as copying the QR Code from others."
- **Evidence:** a printed vendor card (portal `IdCard`) with no vendor photo. The photo box shows the initials **"JJ"**, then `ID NO: CEB-VND-2026-0135`, `JOEL JELMANI`, `PLAZA SUGBO VENDORS ASSOCIATION`, `PEARL`, the issuer `Nestor Dionson Archival` / `Cebu City Mayor`, `Valid Until: Nov 27, 2027`, and the QR. OCR put "JJ" into the Name.
- **Decisions (user, final):**
  - **D1 Upload:** the report photo goes to Firebase Storage at `scan-reports/{scanId}/card.jpg`, attached to that scan's report. The `scans/{scanId}` doc gets `reportPhotoPath`. Scanners can write only the photo for their own scan and cannot read it. Admins and Super Admins can read it. Viewing reports in the portal is **out of scope** (a later feature).
  - **D2 Statuses:** a photo can be reported for exactly the backend `ACTION_STATUSES.reported` list: `not-registered`, `tampered`, `mismatch`, `revoked`, `id-mismatch`.
  - **D3 Retention:** the app keeps **only the last captured photo** of a check whose result is reportable. It stays in the app cache until the inspector leaves the result screen or the report is submitted, and is then deleted. Photos of valid and expired checks are deleted straight after OCR, as today. The photo is never stored in scan history.
  - **D4 UI:** for a reportable result that has a kept photo, a **"View captured photo"** button opens a full-size viewer that also shows the status. The existing **Report** button sends the report **with** the photo. With no photo (for example a typed-ID check on web), Report works as it does today. Upload progress and errors are shown, with retry. The report can still be recorded only once.
  - **D5 Privacy:** the photo is uploaded only when the inspector taps Report.
- **Builds on:** `printed-id-match` (with Amendments A and B), `card-read-progress`, `scanner-core`.
- **Related:** `citypass-portal/docs/features/inspector-reports-log/feature-plan.md` (the portal Inspection Reports log). It adds an optional report note and location, and a report outbox ("Not sent yet") that keeps the prepared photo in the app cache (`report-outbox/`) for at most 24 h while a report cannot be sent. That is a deliberate exception to D3 above (its D10, Q3). The privacy helper there now reads "The photo, your note and your location are sent to Cebu City for investigation."
- **Testing:** Jest, typecheck, lint, the backend unit tests and the emulator tests run on the dev machine. Android device testing is done by the user on an EAS preview APK. No simulator.

## Open questions (the defaults below are used unless the user says otherwise)

1. **New native module.** The plan adds `expo-image-manipulator` to shrink the photo before upload (longest edge 1600 px, JPEG at 0.7, about 200 to 500 KB). This needs **a new EAS preview APK**. If the user does not want a new build, the fallback is to upload the original camera JPEG (about 2 to 5 MB) with a 10 MB Storage cap. That uses more mobile data and uploads more slowly in the field.
2. **Unverified (non-CityPass) QR.** Today no photo is taken when the QR is not CityPass-shaped (the result is `tampered` at once). The user listed "Unverified" as reportable, so the plan takes **one photo in parallel with the check** for these QRs, on Android/iOS only, with no OCR. Default: yes.
3. **Typed fallback after failed auto reads.** If the auto read failed and the inspector then typed the printed ID, the last auto photo of that same QR is kept as the report photo. Default: yes.
4. **Storage retention.** How long admins keep `scan-reports/**`, for example a bucket lifecycle rule that deletes after N days, is not decided here. Photos uploaded where the report call then never succeeded are not cleaned up in this feature. Both are follow-ups.
5. **Cross-service rules.** The Storage rule reads `scans/{scanId}` with `firestore.get()`. On the first deploy the Firebase CLI asks to grant the Storage service agent access to Firestore, and the project owner must accept. If that is not wanted, the fallback is design B: the photo is sent as base64 to a callable that writes it with the Admin SDK, and all client writes to `scan-reports/**` are denied.

## Part 1: OCR must never read the photo-box initials as a detail

### Cause
`parseCardText` uses every line after the `ID NO` anchor, up to the footer, minus fixed text and noise. `isNoise` only drops lines with fewer than 2 letters. When there is no vendor photo, the card prints the portal's `getInitials(fullName)`, which is `initialsOf` in `citypass-portal/packages/ui/src/InitialsAvatar/InitialsAvatar.tsx`: the first character of the first word plus the first character of the last word, upper case, **at most 2 characters**. The printable card in `id-card-html.ts` uses the same rule and falls back to `'?'`. When ML Kit returns the "JJ" block after the ID line, it becomes the first detail, so `splitDetails` makes it the name and shifts everything else down one field.

### Rule (in `citypass/src/utils/card-ocr.ts`, pure and unit tested)
- **Initials-shaped line:** the trimmed OCR line matches `^[A-Z]\s?[A-Z][.,]?$`. That is exactly 2 capital letters, with an optional space between them and an optional trailing `.` or `,`. A 1-letter line is already noise. Three letters is never initials-shaped, because the portal prints at most 2. So business types like "ICE" and "BBQ" are never affected.
- **`placeholderInitials(text)`:** a local copy of the portal rule (first character of the first word plus first character of the last word, upper case), with a comment that points to the portal source. No cross-folder imports, which is the same convention as `normalizeOcrVendorId`. The Verifier's own `initialsOf` handles commas, so it is **not** used, because the printed card uses the portal rule.
- **R1, matched initials are dropped:** after fixed text and noise are filtered, an initials-shaped line is removed when its letters (spaces and punctuation removed) equal `placeholderInitials` of **any contiguous run of the other detail lines**, joined in card order. A name wrapped over two lines therefore still produces its full-name initials. The check runs before `splitDetails`, wherever the line sits (before the name, between fields, after the business type, or inside the name's ML Kit block). The number of lines is small, so all windows are checked (at most n² for about 6 lines).
- **R2, unmatched initials in the name position:** if the **first** remaining detail line is initials-shaped but matches nothing, it is the placeholder of a name that was not read in this photo. It takes up the name slot: `fullName = null`, and the lines after it become association and business type. `isReadingComplete` is then false for this photo, and `mergeCardReading` replaces the text group with a later photo that reads more fields (its strict-superset rule is unchanged).
- **Kept:** an unmatched initials-shaped line anywhere other than first is kept, in card order. Examples are a wrapped name suffix such as `JR` and a real 2-letter business type.
- **Known limit, which fails safe:** a real 2-letter business type that happens to equal the name's initials (for example "TV" for "TOMAS VILLA") is dropped. The field is then sent as not read, which the server marks `unread`, not `mismatch`, so it never makes a valid card look unregistered.
- Update the header comment of `card-ocr.ts` to describe the photo box.

### Backend mirror (`citypass-backend/functions/src/lib/printed-card.ts`)
APKs already in the field send `fullName: "JJ"` and shift the other fields. Defensive server rule in `compareCard`: before `textStatuses`, remove from the read text fields every standalone printed word equal to `recordInitials(record.fullName)`. Only do this when the record name has at least 2 words, and keep a word that is itself a word of that record field. A field emptied this way stays "read" with empty text. The existing boundary re-split (`textStatuses`, where an empty own range moves all of its words in) then moves `JOEL JELMANI` back into the name. Bounds (`MAX_RESPLIT_*`) and the security property are unchanged: the initials are derived from the record's own name, so a card printed with another vendor's name still mismatches. Add a comment that this mirrors the app's photo-box rule.

## Part 2: report a failed check with the captured photo

### Retention model (D3)
- **New pure store `src/utils/report-photo-store.ts`:** `createReportPhotoStore(fs)`, where `fs = { adopt(uri, scanId): string; remove(uri): void }` is injected. It has one **candidate** (before the scan ID is known) and one **slot** `{ scanId, uri }`.
  - `offerCandidate(uri, { preferred })` keeps a single candidate and deletes the replaced file. A `preferred` photo (its reading had a Vendor ID) is not replaced by a later non-preferred one; the later one is deleted instead. Otherwise the newer photo wins. This is the "last captured photo of the check".
  - `discardCandidate()` deletes the candidate.
  - `attach(scanId, status, uri?)`: when `isReportable(status)`, moves the candidate (or the given `uri`) into the slot with `fs.adopt`, which moves it to `Paths.cache/report-photos/{scanId}.jpg`, and deletes any previous slot. Otherwise it deletes the photo. If `scanId` was already released, the photo is deleted at once. This handles a parallel photo that arrives after the inspector has left.
  - `get(scanId)` and `subscribe(listener)` (for `useSyncExternalStore`).
  - `retain(scanId)` and `release(scanId)`. Release defers the delete by one tick and a retain cancels it, so a StrictMode or dev double mount does not delete a photo that is still in use. After the tick the file is deleted and the scan ID is marked released.
  - `consume(scanId)` deletes the file after a successful report.
  - `clear()` deletes everything (sign-out or a user change).
- **Native file ops `src/services/report-photo-files.ts`** (expo-file-system `File`, `Directory`, `Paths`, already a dependency and already used by `text-recognition.ts`): `adopt` (`File.move` into `Paths.cache/report-photos/`), `remove` (best-effort delete that never throws, like `deletePhoto`), and `sweep()`, which deletes the whole `report-photos` directory. `sweep` runs once at app start, so a photo left behind when the app was killed never survives a relaunch. The `.web.ts` version has no files: `adopt` returns the URI, and `remove` and `sweep` do nothing. Jest uses `jest/fakes/report-photo-files.ts`.
- The single store instance is exported from `@/services` (`reportPhotos`). `ScanHistoryProvider` calls `reportPhotos.clear()` when the owner changes or the user signs out. `ScanResult` never gets a photo field, so history stays photo-free.
- **`readCardPhoto(uri, { keep })`** in `text-recognition.ts`: with `keep: true` it does not delete the photo, and the caller (the store) owns it. Without options it behaves as today. The Jest fake mirrors this.

### Scanner flow (`ScannerScreen.tsx`)
- **Auto run:** `readCardPhoto(uri, { keep: true })`, then `reportPhotos.offerCandidate(uri, { preferred: reading.vendorId !== null })`. A photo that threw during OCR is still offered (non-preferred). A stale run, Cancel, or unmount calls `discardCandidate()`.
- `finish(result)` calls `reportPhotos.attach(result.scanId, result.status)` before it opens the result. Valid and expired results delete the photo at that point.
- **Typed fallback** (`onTypeInstead`, then `onPrintedId`): the candidate from the auto run is kept until the check returns, then `attach` is called. Cancel discards it.
- **Non-CityPass QR (open question 2), native only:** `const photo = viewfinder.current?.takePicture().catch(() => null)` runs in parallel with `check(data)`. The result opens at once, and when the photo resolves it is attached with `attach(scanId, status, uri)`. A camera failure means no photo and no error shown. On web no photo is taken.
- A failed check with no result keeps today's behaviour (the step stays open); the candidate is kept for the retry.

### Service and API (app)
- `src/services/scans.ts`:
  - `RecordedAction` gets `withPhoto?: boolean`.
  - `ScanErrorCode` gets `'upload'` ("The photo did not upload. Check your connection and try again.") and `'photo-rejected'` ("The photo could not be attached to this scan.").
  - `ScanService` gets `uploadReportPhoto(scanId: string, uri: string, onProgress?: (fraction: number) => void): Promise<void>`, and `recordAction(scanId, action, options?: { withPhoto?: boolean })`.
- `src/services/scans.firebase.ts`: the backend is injected as `{ call, downloadUrl, prepareReportJpeg, uploadBytes }`. `uploadReportPhoto`:
  1. `prepareReportJpeg(uri)` resizes with expo-image-manipulator, re-encodes as JPEG, reads the bytes with `new File(uri).bytes()`, and returns `{ bytes, cleanup }`.
  2. Uploads with `uploadBytesResumable(ref(storage, 'scan-reports/{scanId}/card.jpg'), bytes, { contentType: 'image/jpeg' })`, which accepts a `Uint8Array` (checked in the installed `@firebase/storage` types), and reports `bytesTransferred / totalBytes`.
  3. Always calls `cleanup()` to delete the resized temp file.
  - Error mapping: `storage/unauthorized` → `photo-rejected`. `storage/retry-limit-exceeded`, `storage/canceled`, network errors and others → `upload`.
  - `recordAction` with `withPhoto` sends `{ scanId, action, reportPhoto: true }` and maps `res.reportPhoto` to `withPhoto`.
- `src/services/firebase/storage.ts`: adds `uploadReportBytes(path, bytes, onProgress)`. `src/services/firebase/report-jpeg.ts` (with a `.web.ts` version that rejects with `upload`) holds `prepareReportJpeg`.
- `src/services/firebase/dto.ts`: the `recordScanAction` request gets `reportPhoto?: boolean`, and `ScanActionDto` gets `reportPhoto?: boolean`.
- `src/services/firebase/errors.ts`: `toScanError` maps `failed-precondition` with `details.reason === 'report-photo-missing'` to `photo-rejected`. Every other `failed-precondition` still maps to `already-recorded`.
- `src/utils/scan-status.ts`: `isReportable(status)` returns `actionContent(status).action === 'reported'`. It is unit tested to be exactly the 5 statuses in D2.
- `jest/fakes/scans.ts`:
  - `uploadReportPhoto` records `__calls.uploadReportPhoto: [scanId, uri][]` and supports `__failNextUpload(error)`, plus progress callbacks of 0.5 and then 1.
  - `recordAction` records `withPhoto` in `__calls.recordActionOptions` and rejects `withPhoto` when no upload was made for that scan (`photo-rejected`), the same as the server.

### Result screen (`src/screens/scanner/ScanResult/`)
- `ScanResultScreen` reads `photoUri = useReportPhoto(scanId)` (a new hook that combines `useSyncExternalStore` with `retain`/`release` in an effect on mount and unmount). `photoUri` is null when the status is not reportable.
- **`ResultActions`:** new props `photoUri: string | null` and `onViewPhoto`.
  - Reportable, not yet recorded, photo kept:
    - an outline Button **"View captured photo"** (icon `photo`, `testID="view-photo"`, accessibility label "View captured photo of the ID card") above the Report button;
    - a helper line under Report: "The captured photo will be sent with the report.";
    - Report runs `uploadReportPhoto` and then `recordAction(..., { withPhoto: true })`.
  - **Progress:** the Report button shows the loading label "Uploading photo… 45%" (whole percent), then "Saving…". The percent is also announced through a polite live region.
  - **Errors:** `upload` shows the message with the error colour and `accessibilityRole="alert"`, and the button label becomes **"Retry report"**. Retry uploads again; the photo may be overwritten because nothing has been recorded yet. If the upload succeeded but `recordAction` failed, retry skips the upload (an `uploaded` flag in component state for this scan).
  - `photo-rejected` also shows a secondary Button **"Report without photo"**, which records without the photo, so a rejected photo never blocks the report.
  - **Success:** `markRecorded(scanId, { action, actionAt, withPhoto: true })`, then `reportPhotos.consume(scanId)`. The View button disappears and the done label reads "Reported · 10:42 · with photo".
  - With no photo kept, Report works exactly as today. Valid and expired results never show the View button.
- **New `ReportPhotoViewer/`** (index.ts, styles.ts, ReportPhotoViewer.tsx): a React Native core `Modal` with `animationType="slide"`, `onRequestClose` for the Android back button, and `statusBarTranslucent`. The modal is used instead of a route so that leaving the result screen is the only exit and retention stays tied to the result screen.
  - Contents:
    - a header with a close `IconButton` (label "Close photo", 44 pt or larger);
    - the status title and label from `statusContent(result)`, with the status icon and tone (colour is never the only signal);
    - "Checked at hh:mm";
    - the photo through `expo-image` `Image` (already a dependency) with `contentFit="contain"`, full width, `accessibilityRole="image"`, and the label "Captured photo of the ID card. Result: <title>";
    - the note "This photo stays on this phone unless you tap Report."
  - Read-only. Theme tokens come from `useTheme()`, with the backdrop `theme.scrim` or `inverseSurface`, and it works in light and dark mode.
  - If the file is gone (`Image` `onError`), it shows "The photo is no longer available." with Close.
- `packages/ui/src/Icon/icons.ts`: add `photo` (iOS `photo`, Material `photo`).
- `docs/project-structure.md` conventions apply: screen sub-folders with index, styles and component files, styles in `styles.ts`, and no inline colours.

### Backend (`citypass-backend/`)
- `functions/src/lib/config.ts`: `SCAN_REPORT_PREFIX = "scan-reports"`, `REPORT_PHOTO_FILE = "card.jpg"`, `REPORT_PHOTO_MAX_BYTES = 2 * 1024 * 1024` (10 MB if open question 1 takes the fallback), and `reportPhotoPath(scanId)`.
- `functions/src/lib/types.ts`: `ScanDoc.reportPhotoPath?: string`, and `ScanActionDto.reportPhoto?: boolean`.
- `functions/src/scans/record-scan-action.ts`:
  - `parseRecordScanActionRequest` accepts an optional `reportPhoto`. It must be a boolean (otherwise `invalid-argument`), and `true` is only allowed with `action: "reported"` (otherwise `invalid-argument`: "reportPhoto is only allowed with action reported.").
  - The callable runs in this order:
    1. read the scan and `assertCanRecord` (fail fast, and do not reveal Storage state to non-owners);
    2. when `reportPhoto` is set, `bucket.file(reportPhotoPath(scanId)).getMetadata()`: it must exist with `contentType === "image/jpeg"` and size at most the cap, otherwise `failed-precondition` "The report photo was not found." with `details: { reason: "report-photo-missing" }`;
    3. a transaction that runs `assertCanRecord` again and updates `{ action, actionBy, actionAt, reportPhotoPath }`; `reportPhotoPath` is only written when `reportPhoto` is set.
  - The response includes `reportPhoto: true` when the photo was linked.
  - Without `reportPhoto` the behaviour is unchanged (backward compatible with installed APKs).
- `storage.rules`: add `isAdmin()` (claim `admin`; an expanded Super Admin has it, and `superAdmin` alone grants nothing, as in the existing tiers), and:
  ```
  match /scan-reports/{scanId}/{fileName} {
    function scanDoc() { return firestore.get(/databases/(default)/documents/scans/$(scanId)); }
    allow read: if isAdmin();
    allow create, update: if (isOfficer() || isInspector())
      && fileName == 'card.jpg'
      && request.resource.size <= 2 * 1024 * 1024
      && request.resource.contentType == 'image/jpeg'
      && scanDoc().data.scannedBy == request.auth.uid
      && scanDoc().data.status in ['not-registered', 'tampered', 'mismatch', 'revoked', 'id-mismatch']
      && !('action' in scanDoc().data);
  }
  ```
  - No delete is allowed for anyone, and scanners cannot read. Update the header comment.
- `firestore.rules`: no change. Scans stay server-only, and a cross-service `firestore.get` from Storage rules is not limited by the Firestore client rules.
- `README.md`: document the `recordScanAction` `reportPhoto` field, the Storage path and its rules, and the deploy prompt for cross-service rules (open question 5).

## Dependencies and risks
- **Packages:** `expo-image-manipulator`, installed with `npx expo install expo-image-manipulator` (the SDK 58 version) from `citypass/`. Already present and reused: `expo-file-system` (~58.0.14), `expo-image`, `firebase` (Storage SDK already used for `getDownloadURL`), and `expo-camera`.
- **Native / dev build needed: yes.** `expo-image-manipulator` is a native module, so the user needs a new EAS preview APK. No `android/` or `ios/` edits. Without the new build, `prepareReportJpeg` must fail cleanly as `upload` (use `requireOptionalNativeModule`, the same pattern as `text-recognition.ts`), so an old dev build shows the error rather than crashing.
- **Expo docs:** the developer must confirm against `https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/` (the context API `ImageManipulator.manipulate(uri).resize(...).renderAsync()` then `saveAsync({ compress, format: SaveFormat.JPEG })`), `…/sdk/filesystem/`, and the React Native `Modal` docs for RN 0.88. The planner had no web access. `File.bytes()`, `File.move()`, `Directory`, `Paths.cache` and `uploadBytesResumable(ref, Uint8Array, metadata)` were checked in the installed type definitions (`node_modules/expo-file-system/build/internal/NativeFileSystem.types.d.ts`, `@firebase/storage/dist/storage-public.d.ts`). `expo-image-manipulator` is not installed yet, so its API was **not** checked.
- **Risks:**
  - **OCR false drops:** a 2-letter business type equal to the name's initials is dropped. This is safe: the field is sent as not read, never a mismatch. Covered by a test.
  - **Cross-service rules:** these need the IAM grant on deploy (open question 5). The emulator must run Firestore and Storage together (it already does: `test:emulator` uses `auth,firestore,storage,functions`). If the installed firebase-tools does not evaluate `firestore.get` in the Storage emulator, stop and report it rather than weaken the rule.
  - **Orphan uploads:** a photo uploaded where the callable then never ran stays in the bucket without a `reportPhotoPath`. Only admins can read it. Clean-up is a follow-up (open question 4).
  - **Upload size and slow networks:** about 300 KB after resizing. Progress and retry are shown. The report is not recorded until the photo is linked, so no half-reported state is visible to the inspector.
  - **Race:** the parallel photo for a non-CityPass QR can arrive after the inspector has left the result. `attach` on a released scan ID deletes it at once (tested).
  - **StrictMode / remounts:** deferred release with `retain` cancelling it (tested).
  - **App killed while a photo is kept:** `sweep()` at the next start deletes `report-photos/`. The camera's own cache file is moved into that directory, so nothing is left behind in `Camera/`.
  - **Privacy (D5):** the photo shows the vendor's card and may show a face. It stays on the device unless Report is tapped. It is never in history, AsyncStorage or logs (no `console` of URIs). It is readable only by admins. Tests use synthetic images and names only; the JOEL JELMANI strings are the user's reported card, used only as OCR text fixtures.
  - **Web:** no OCR and no parallel photo, so there is never a kept photo and Report works as today. `report-photo-files.web.ts` and `report-jpeg.web.ts` keep the web export building.

## Implementation steps
1. **OCR placeholder rule:** add `placeholderInitials`, the initials-shape test, and R1/R2 in `card-ocr.ts`. Add regression tests in `src/utils/__tests__/card-ocr.test.ts` for the exact JOEL JELMANI card text in these block orders:
   - (a) "JJ" before the ID line;
   - (b) "JJ" as its own block right after the ID line (the reported bug);
   - (c) between the name and the association;
   - (d) after "PEARL" and before the issuer;
   - (e) inside the name block (`"JJ\nJOEL JELMANI"`);
   - (f) the spaced variant `"J J"`;
   - (g) the name not read (`[…ID, "JJ", "PLAZA SUGBO VENDORS ASSOCIATION", "PEARL", …]`), which gives `fullName` null, the association and business type read, and `isReadingComplete` false.

   Also add these "must keep" tests:
   - business type `ICE`;
   - a wrapped name `"JUAN DELA CRUZ"` + `"JR"`, which stays "JUAN DELA CRUZ JR";
   - a 2-letter business type `"TV"` with a different name, which is kept;
   - the existing clean, wrapped and footer cases unchanged.

   Add a merge test in `card-read-progress.test.ts`: photo (g) followed by a full photo gives the full name.
2. **Backend mirror:** the initials strip in `printed-card.ts` `compareCard`. Tests in `test/unit/printed-card.test.ts`:
   - the old APK payload `{ fullName: "JJ", associationName: "JOEL JELMANI PLAZA SUGBO VENDORS ASSOCIATION", businessType: "PEARL" }` against the JOEL JELMANI record gives all `match`;
   - `fullName: "JJ JOEL JELMANI"` gives `match`;
   - another vendor's name with that vendor's initials still gives `mismatch`;
   - a one-word record name strips nothing.
3. **Backend report photo:** config constants, types, `recordScanAction` `reportPhoto`, and `storage.rules`.
   - Unit tests (`test/unit/scanner.test.ts` or `callable-logic.test.ts`) for request parsing: `reportPhoto` not a boolean, `reportPhoto` with `inspected`, and absent `reportPhoto` unchanged.
   - Emulator callable tests (`test/emulator/callables.test.ts`):
     - with an uploaded JPEG: the photo is linked, the doc has `reportPhotoPath = scan-reports/{id}/card.jpg`, and the response has `reportPhoto: true`;
     - a missing file, a PNG, or an oversize file gives `failed-precondition` with reason `report-photo-missing` and no `action` written;
     - another user's scan gives `permission-denied` before Storage is checked;
     - a second report gives `failed-precondition` (already recorded);
     - no `reportPhoto` behaves as before.
   - Emulator rules tests (`test/emulator/rules.test.ts`): see AC12. Update the README.
4. **Pure retention store** `src/utils/report-photo-store.ts`, `isReportable` in `scan-status.ts`, and unit tests (AC5, AC6).
5. **File ops and wiring:** `src/services/report-photo-files.ts` and its `.web.ts` version, the `reportPhotos` instance plus a startup `sweep()` in `src/services/index.ts` / `RootNavigator`, `clear()` in `ScanHistoryProvider`, the `readCardPhoto(uri, { keep })` option, and the Jest fakes (`jest/fakes/report-photo-files.ts`, the text-recognition fake, `jest.setup.tsx`). Tests in `src/services/__tests__/text-recognition.test.ts` for `keep`.
6. **Scanner retention:** the `ScannerScreen` candidate/attach calls for the auto run, the typed fallback, and the parallel photo for non-CityPass QRs. Tests in `Scanner/__tests__/ScannerScreen.test.tsx` (AC7).
7. **Scan service upload:** `scans.ts` types and error codes, `scans.firebase.ts` (`uploadReportPhoto`, `recordAction` options), `firebase/storage.ts`, `firebase/report-jpeg.ts` (+ web), `dto.ts`, `errors.ts`, `instances.ts`, and the Jest fake. Install `expo-image-manipulator` with `npx expo install`. Tests in `scans.firebase.test.ts` and `firebase-errors.test.ts` (AC9).
8. **Result screen UI:** the `useReportPhoto` hook, the `ResultActions` view, report-with-photo and progress/retry, the `ReportPhotoViewer` modal, the `photo` icon, and the done label. Tests in `ScanResult/__tests__/ScanResultScreen.test.tsx`, plus a new `ReportPhotoViewer/__tests__/ReportPhotoViewer.test.tsx` and `ResultActions/__tests__/ResultActions.test.tsx` (AC8, AC10, AC11).
9. **Docs:** a pointer from `printed-id-match/feature-plan.md` (Related section) to this plan. Run every command in AC14.

## Acceptance criteria
- **AC1 (OCR, reported bug):** Given the OCR blocks of the JOEL JELMANI card with "JJ" in any of the orders (a) to (f), when `parseCardText` runs, then the result is `{ vendorId: "CEB-VND-2026-0135", fullName: "JOEL JELMANI", associationName: "PLAZA SUGBO VENDORS ASSOCIATION", businessType: "PEARL", expiryDate: "2027-11-27" }`, and no field contains "JJ".
- **AC2 (OCR, name not read):** Given case (g), then `fullName` is null, "JJ" is in no field, and `isReadingComplete` is false. Merging (g) with a later full photo gives fullName "JOEL JELMANI".
- **AC3 (OCR, no false drops):** "ICE" (3 letters), a wrapped "JR" suffix and an unmatched 2-letter business type are kept in card order. All existing `card-ocr` and `card-read-progress` tests pass unchanged.
- **AC4 (server mirror):** `compareCard` gives `match` for the name, association and business type with the old-APK shifted payload and with "JJ JOEL JELMANI". It still gives `mismatch` for another vendor's name, even when that card's own initials are present.
- **AC5 (status gating):** `isReportable` is true for exactly `not-registered`, `tampered`, `mismatch`, `revoked` and `id-mismatch`, and false for `valid` and `expired`. This list is equal to the backend `ACTION_STATUSES.reported` (checked by a test that lists both).
- **AC6 (retention store):** unit tests with a fake fs show:
  - only one candidate exists (the replaced file is removed, and a preferred photo is not replaced by a non-preferred one);
  - `attach` with a non-reportable status removes the photo;
  - `attach` with a reportable status adopts the photo and removes the previous slot;
  - `release` removes the photo after the deferred tick, unless `retain` came first;
  - `attach` after `release` removes the photo at once;
  - `consume` and `clear` remove the files.
- **AC7 (scanner):** in Jest with OCR on:
  - a valid or expired check calls `deletePhoto`/`remove` for every photo taken and leaves no kept photo;
  - an `id-mismatch` / `not-registered` / `revoked` / `mismatch` / `tampered` (bad signature) check keeps exactly one photo for that `scanId`, and every other photo of the run is removed;
  - Cancel / Scan again removes the candidate;
  - a non-CityPass QR on native takes one photo, the check is not delayed, and the photo is attached to the `tampered` scan;
  - no `ScanResult` in history has a photo field.
- **AC8 (result UI visibility):** Given a reportable result with a kept photo, the **"View captured photo"** button is on screen with the Report button and the helper line. Given a reportable result with no photo, valid, or expired, there is no View button. After a successful report the View button is gone.
- **AC9 (report with photo):** pressing Report on a result with a photo calls `uploadReportPhoto(scanId, uri)` and then `recordAction(scanId, 'reported', { withPhoto: true })`, in that order. Progress shows "Uploading photo… 50%". On success the done label is "Reported · <time> · with photo" and the local file is removed. Without a photo, Report calls only `recordAction(scanId, 'reported')`, as today. Firebase service tests cover these requests:
  - the upload uses Storage path `scan-reports/{scanId}/card.jpg` with contentType `image/jpeg`;
  - `cleanup()` is called;
  - the callable gets `{ scanId, action: 'reported', reportPhoto: true }`;
  - `storage/unauthorized` maps to `photo-rejected`, other storage errors map to `upload`, and `failed-precondition` with reason `report-photo-missing` maps to `photo-rejected`.
- **AC10 (errors and retry):**
  - An upload failure shows the `upload` message as an alert and a **"Retry report"** button, and nothing is recorded. Retry uploads again.
  - A `recordAction` failure after a successful upload: retry does not upload again.
  - `photo-rejected` offers **"Report without photo"**, which records without a photo.
  - A second report attempt after success is impossible (the done state, as today).
  - `not-authorized` still signs out.
- **AC11 (viewer):**
  - "View captured photo" opens a modal with the photo (`accessibilityRole="image"`, label including the status title), the status title, label and icon, the check time, and the privacy note.
  - "Close photo" and the Android back button (`onRequestClose`) close it.
  - A missing file shows "The photo is no longer available.".
  - Every touch target is 44 pt or larger, all colours come from theme tokens, and it renders in light and dark mode (Jest renders both schemes).
- **AC12 (Storage rules, emulator):**
  - Allowed: the scanner who made a reportable, not-yet-reported scan can `put` `scan-reports/{scanId}/card.jpg` as `image/jpeg`, 2 MB or smaller, and can overwrite it before the report.
  - **Denied:**
    - another user's scan;
    - a scan with status `valid` or `expired`;
    - a scan that already has `action`;
    - a missing scan doc;
    - a PNG, or a file larger than 2 MB;
    - any other file name;
    - an anonymous or plain user;
    - a scanner reading its own upload;
    - any delete.
  - Admins (`admin` claim) and expanded Super Admins can read. `{ superAdmin: true }` alone cannot. The existing `vendor-photos` tests are unchanged.
- **AC13 (callable):**
  - `recordScanAction` with `reportPhoto: true` links the photo (`reportPhotoPath` on the scan doc).
  - It rejects a missing, non-JPEG or oversize photo with `failed-precondition` and the `report-photo-missing` reason, and no action is written.
  - It rejects `reportPhoto` with a non-`reported` action, or a non-boolean `reportPhoto`, with `invalid-argument`.
  - It checks ownership before Storage.
  - Calls without `reportPhoto` behave exactly as before.
- **AC14 (gates):** these all pass:
  - in `citypass/`: `npx jest`, `npx tsc --noEmit`, `npx expo lint`;
  - in `citypass-backend/functions/`: `npm run lint`, `npm run build`, `npm test`, `npm run test:emulator`.

  `npx expo install --check` reports no mismatch. The web export still builds. The user confirms on an EAS preview APK (a new build because of the new native module) that the JJ card reads correctly and that a report uploads.
- **AC15 (privacy):**
  - No upload happens without an explicit Report tap (no Storage call in any test that does not press Report).
  - The photo URI is never written to history, AsyncStorage or logs.
  - Test fixtures are synthetic images and data.

## Expected changed files
**App (`citypass/`)**
- `package.json` (+ lockfile): `expo-image-manipulator`
- `src/utils/card-ocr.ts`, `src/utils/__tests__/card-ocr.test.ts`, `src/utils/__tests__/card-read-progress.test.ts`
- `src/utils/report-photo-store.ts` (new), `src/utils/__tests__/report-photo-store.test.ts` (new)
- `src/utils/scan-status.ts`, `src/utils/__tests__/scan-status.test.ts`
- `src/services/report-photo-files.ts`, `src/services/report-photo-files.web.ts` (new)
- `src/services/text-recognition.ts`, `src/services/text-recognition.web.ts`, `src/services/__tests__/text-recognition.test.ts`
- `src/services/scans.ts`, `src/services/scans.firebase.ts`, `src/services/__tests__/scans.firebase.test.ts`
- `src/services/firebase/storage.ts`, `src/services/firebase/report-jpeg.ts`, `src/services/firebase/report-jpeg.web.ts` (new), `src/services/firebase/index.ts`, `src/services/firebase/dto.ts`, `src/services/firebase/errors.ts`, `src/services/__tests__/firebase-errors.test.ts`
- `src/services/instances.ts`, `src/services/index.ts`
- `src/hooks/use-scan-history.tsx`, `src/hooks/use-report-photo.ts` (new)
- `src/navigations/RootNavigators/RootNavigator.tsx` (startup sweep)
- `src/screens/scanner/Scanner/ScannerScreen.tsx`, `src/screens/scanner/Scanner/__tests__/ScannerScreen.test.tsx`
- `src/screens/scanner/ScanResult/ScanResultScreen.tsx`, `ScanResult/ResultActions/ResultActions.tsx`, `ResultActions/styles.ts`, `ResultActions/__tests__/ResultActions.test.tsx` (new)
- `src/screens/scanner/ScanResult/ReportPhotoViewer/{index.ts,styles.ts,ReportPhotoViewer.tsx,__tests__/ReportPhotoViewer.test.tsx}` (new)
- `src/screens/scanner/ScanResult/__tests__/ScanResultScreen.test.tsx`
- `packages/ui/src/Icon/icons.ts`
- `jest/fakes/scans.ts`, `jest/fakes/text-recognition.ts`, `jest/fakes/report-photo-files.ts` (new), `jest/fakes/index.ts`, `jest.setup.tsx`
- `docs/features/scan-report-photo/feature-plan.md` (this file), `docs/features/printed-id-match/feature-plan.md` (Related pointer)

**Backend (`citypass-backend/`)**
- `storage.rules`, `README.md`
- `functions/src/lib/config.ts`, `functions/src/lib/types.ts`, `functions/src/lib/printed-card.ts`
- `functions/src/scans/record-scan-action.ts`
- `functions/test/unit/printed-card.test.ts`, `functions/test/unit/scanner.test.ts` (or `callable-logic.test.ts`)
- `functions/test/emulator/callables.test.ts`, `functions/test/emulator/rules.test.ts`, `functions/test/emulator/helpers.ts` (Storage seed helper, if needed)

**Not changed:** `firestore.rules`, the `verifyPass` / `lookupPass` callables, anything under `android/` / `ios/`, and the portal (`citypass-portal/`; viewing reports is out of scope).

## Amendment A1 (orchestrator decision, 2026-12-01): upload through the callable, not client Storage writes
To avoid cross-service Storage rules (`firestore.get` in `storage.rules` needs an IAM grant on first deploy) and to keep every check server-side:
- The app resizes the photo with `expo-image-manipulator` (long edge ≤ 1600 px, JPEG quality ~0.7) and sends it **base64 in the report call**: `recordScanAction({ scanId, action: 'reported', reportPhoto: { contentType: 'image/jpeg', data: <base64> } })`. No client Storage SDK upload.
- The callable checks the request size (decoded ≤ 2 MB, JPEG magic bytes `FF D8 FF`), ownership and status, writes the file with the Admin SDK to `scan-reports/{scanId}/card.jpg`, then sets `reportPhotoPath` and the action in its transaction. A failed write leaves the scan unreported (retry allowed).
- `storage.rules`: `scan-reports/**` is closed to all clients (read: admin/superAdmin custom claim only; write: never). No `firestore.get` in Storage rules.
- Upload progress becomes a single "Sending report with photo…" busy state (no percentage).
- AC9, AC10, AC12 and AC13 are read with these changes: the Storage-rules tests assert clients cannot write `scan-reports/**` and only admins can read; the callable tests cover base64 validation (bad type, oversize, not JPEG), ownership, status, and the stored file + `reportPhotoPath`.
- Open question 5 (IAM prompt) no longer applies.
