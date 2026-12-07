# Feature plan: match the printed ID card to its QR code

- **Date:** 2026-11-26
- **Request:** "update the scanner backend to match the printed ID Card details to QR Code. If the details of printed ID does not match to QR Code that means it is unregistered, and the QR Code is registered and printed ID does not match show the QR Code is belong to clickable account. lastly show unverified or failed if QRCode is different from our QR Code pattern."
- **Decisions (user, 2026-11-26):**
  - The inspector **types the Vendor ID printed on the card** after scanning the QR; the server compares it with the QR. No OCR.
  - Tapping the QR's owner opens a new read-only **Vendor profile screen** in the scanner app (scanner-safe fields only).
- **Builds on:** `scanner-core` (verifyPass, lookupPass, recordScanAction, Scanner / Scan Result screens).

## Behaviour

QR scan flow (camera) becomes two steps: scan → enter printed ID → check. The manual "Enter Vendor ID" fallback (no QR, `lookupPass`) is unchanged.

_Superseded by `remove-manual-entry`: the standalone manual Vendor ID entry was removed from the app; the in-flow typed printed ID after a QR scan stays._

| Case | Server status | Result screen |
|---|---|---|
| QR is not a CityPass code: not `CP1.<payload>.<sig>`, bad payload, or bad signature | `tampered` | Red banner **"Failed"**, card **"Unverified QR Code"**: "This QR code is not a valid CityPass code." No printed-ID prompt when the format is already wrong on the device (see App). |
| Valid QR, printed ID **≠** QR's vendor ID, QR's vendor **is registered** | `id-mismatch` (new) | Red banner **"Unregistered ID Card"**: "The printed Vendor ID does not match this QR code." Shows the printed ID typed, then **"This QR code belongs to"** + a tappable row (initials/photo, full name, vendor ID, chevron) → Vendor profile. |
| Valid QR, printed ID ≠ QR's vendor ID, QR's vendor **not registered** | `not-registered` | Existing Not Found result (printed ID shown as the checked ID). |
| Valid QR, printed ID **=** QR's vendor ID | existing chain | not-registered → revoked → mismatch (stale/superseded token) → expired → valid, exactly as today. |

Printed-ID comparison is exact after trimming and upper-casing (`ceb-vnd-2026-0135` = `CEB-VND-2026-0135`).

## Backend (`citypass-backend/functions`)

1. `src/lib/types.ts`
   - `PassStatus` adds `"id-mismatch"`.
   - `VerifyPassDto` adds optional `printedId?: string` (echo of the normalized printed ID) and, for `id-mismatch`, `ownerStatus?: "valid" | "expired" | "revoked"` (pass status of the QR's owner, for the profile screen). `vendor` = the QR owner's `PassVendorSummary` (same scanner-safe fields as today: never birth date, addresses, contact number, emergency contact).
   - `ScanDoc` adds optional `printedId: string | null`.
2. `src/vendors/verify-pass.ts`
   - Request becomes `{ token: string; printedId?: string }`. `printedId`, when present, must be a well-formed Vendor ID (`isVendorId` after trim + upper-case) or the call fails `invalid-argument` ("printedId must look like CEB-VND-YYYY-NNNN.") **before** any scan doc is written. Absent `printedId` keeps today's behaviour exactly (backward compatible).
   - `decidePass(token, ring, loadVendor, now, printedId?)` order: tampered → (printedId given and ≠ token id: QR vendor missing → `not-registered`; else `id-mismatch` with `ownerStatus` = revoked / expired / valid by the same rules) → existing chain.
   - The `scans` doc records `printedId` (or null) with the status.
3. `src/scans/record-scan-action.ts`: `reported` fits `id-mismatch` (any red status). `inspected` / `renewal-flagged` do not.
4. Tests: unit tests for every row of the table above (including case-insensitive match, absent printedId unchanged, malformed printedId rejected without a scan doc, ownerStatus values); emulator callable tests for `id-mismatch` + audit doc `printedId`; `recordScanAction` accepts `reported` on `id-mismatch`. README callable docs updated.

## App (`citypass/`)

1. `src/services/scans.ts`: `PassStatus` adds `'id-mismatch'`; `ScanResult` adds `printedId: string | null` and `ownerStatus?: 'valid' | 'expired' | 'revoked'`; `verifyQr(token, printedId)`. `scans.firebase.ts` sends `printedId` and maps the new fields; Jest fake updated.
2. `src/hooks/use-pass-check.ts`: `check('qr', token, printedId)`.
3. Scanner screen (`src/screens/scanner/Scanner/`): after the camera accepts a QR:
   - If the text is not CityPass-shaped (not `CP1.` with three dot-separated parts — reuse/extend `utils/qr-payload.ts`), call `verifyQr` with no printed ID at once → server records `tampered` → Failed result. No prompt.
   - Otherwise pause scanning and show a **"Printed ID" step** (new sub-component `PrintedIdCard/`): title "Enter the Vendor ID printed on the card", a `TextField` (placeholder `CEB-VND-2026-0418`, auto-capitalize characters, no autocorrect, same inline format validation as manual entry including sequence ≥ 0001), **Check** button (loading state), and **Cancel / Scan again** that discards the QR and resumes the camera. The field is **not** prefilled from the QR. Return key submits.
   - Works with the existing scan gate (no duplicate checks while the step is open).
4. Scan Result screen (`src/screens/scanner/ScanResult/`):
   - `StatusBanner`: `tampered` → title "Failed"; `id-mismatch` → "Unregistered ID Card" (red, same style as other red statuses).
   - `UnverifiedCard` for a `tampered` QR is titled **"Unverified QR Code"** with "This QR code is not a valid CityPass code." (manual lookups keep "Unverified Vendor ID").
   - New `MismatchCard/`: "Printed Vendor ID" + the typed ID; "This QR code belongs to"; a tappable owner row (`InitialsAvatar`/photo, full name, vendor ID, chevron; `accessibilityRole="button"`, label "View account of <name>") → `router.push('/vendor/<scanId>')`.
   - `ResultActions`: `id-mismatch` offers **Report** (same as other red statuses).
5. New route + screen: `src/app/(scanner)/vendor/[scanId].tsx` → `src/screens/scanner/VendorProfile/` (index.ts, styles.ts, VendorProfileScreen.tsx). Reads the scan from in-memory history (`use-scan-history`) by `scanId` and shows the QR owner: photo (or initials), full name, vendor ID, association, business type, expiry date, and a pass-status badge from `ownerStatus` (Valid / Expired / Revoked). Read-only, back button to the result. Unknown `scanId` (e.g. after reload) → empty state "This scan is no longer available." with a button back to Scanner. Protected by the existing auth guard.
6. History row / labels: `id-mismatch` shows "Unregistered ID Card"; `tampered` shows "Failed".
7. Follow `docs/project-structure.md` (screen folders with index/styles/component, styles in `styles.ts`, route files only import from `src/screens`). Light/dark mode, 44 pt touch targets, works at 320–430 px web and on Android.
8. Tests: printed-ID step (validation, submit, cancel resumes scanning, no prompt for non-CityPass text), result screen for `tampered` and `id-mismatch` (titles, owner row navigates), vendor profile (data + missing scan state), service mapping of the new fields.

## Acceptance criteria

- **AC1** Scanning a valid CityPass QR shows the printed-ID step; the field is empty; malformed IDs (incl. sequence 0000) show the inline error and make no server call; Cancel resumes the camera.
- **AC2** Printed ID equal to the QR's vendor ID (any letter case) gives exactly today's result (valid / expired / revoked / mismatch / not-registered).
- **AC3** Printed ID different from a registered QR's vendor gives the red **"Unregistered ID Card"** result showing the typed printed ID and **"This QR code belongs to"** the QR owner's name and vendor ID.
- **AC4** Tapping the owner row opens the Vendor profile with photo/initials, name, vendor ID, association, business type, expiry and Valid/Expired/Revoked badge; no birth date, address or contact number anywhere; back returns to the result; a missing scan shows the empty state.
- **AC5** A QR that is not a CityPass code (wrong prefix/format, bad payload or bad signature) gives the red **"Failed"** result with **"Unverified QR Code"**; non-CityPass text skips the printed-ID step.
- **AC6** Every check writes one `scans` doc with `status`, `method: "qr"` and `printedId` (null when none); a malformed `printedId` is rejected `invalid-argument` with no scan doc; requests without `printedId` behave as before.
- **AC7** `recordScanAction` allows `reported` on `id-mismatch` and rejects `inspected` / `renewal-flagged` there; the result screen offers Report.
- **AC8** Manual Vendor ID entry (`lookupPass`) is unchanged.
  - _Superseded by `remove-manual-entry`: the app no longer offers manual Vendor ID entry; the backend `lookupPass` is unchanged._
- **AC9** Backend unit + emulator tests and app jest pass; app `tsc --noEmit` and `expo lint` pass; backend lint/build pass; web export still builds.
- **AC10** Tests use synthetic data only; no real vendor data in fixtures or reports.

## Amendment A (2026-11-26): capture the printed card (OCR) instead of typing

- **Request:** "please capture the printed vendor ID instead, of entering. Capture also the name, association, type of business and etc. make sure this is to match from QR Code when scanning." / "like from picture to text value."
- **Printed card front** (portal `IdCard`): `ID NO: <vendorId>`, NAME (upper case), association, business type (upper case), `Valid Until: Mmm DD, YYYY`, issuer lines, and the QR on the same face.

### Flow (replaces the typed printed-ID step on Android/iOS)
1. Camera reads the QR (unchanged). Non-CityPass text → Failed at once (unchanged).
2. **Capture step** (`Scanner/CardCapture/`): same camera preview (only one preview mounted), a card-shaped guide overlay, text "Hold the front of the ID card inside the frame", a round **Capture** shutter button (44 pt+, label "Capture ID card"), and **Cancel / Scan again**.
3. Capture → `CameraView.takePictureAsync` → on-device OCR with **`expo-text-extractor`** (`extractTextFromImage(uri)`: ML Kit on Android, Apple Vision on iOS). The photo stays on the device and is deleted right after OCR; it is never uploaded or stored.
4. **"Read from card" review panel**: Vendor ID, Name, Association, Business type, Valid until, each with the value read or "Not read". Read-only (no editing). Buttons: **Check** (disabled unless Vendor ID and Name were read) and **Retake**. If Vendor ID or Name is not read: message "Couldn't read the card. Retake the photo in good light, without glare."
5. **Fallback**: when text extraction is unsupported (`isSupported` false, web) or after 2 failed reads, show "Type the printed ID instead" → the existing `PrintedIdCard` (vendor ID only). Web always uses this fallback.

### Parsing (pure util `src/utils/card-ocr.ts`, unit tested with synthetic OCR line arrays)
- Vendor ID: the `CEB-VND-YYYY-NNNN` pattern anywhere (tolerate spaces around dashes and OCR swaps O→0, I/l/|→1, S→5, B→8 in the year/sequence digits only); prefer the line with `ID NO`.
- Name / association / business type: the first three non-empty lines after the ID line, skipping fixed card text (issuer name/title, "Valid Until", city/seal header words).
- Valid until: `Valid Until: Mmm DD, YYYY` → `YYYY-MM-DD`.

### Backend
- `verifyPass` request: `{ token, printed?: { vendorId: string; fullName?: string; associationName?: string; businessType?: string; expiryDate?: string } }`. The earlier `printedId` stays accepted as `printed.vendorId` (backward compatible). `printed.vendorId` is validated as before; other fields are strings ≤ 200 chars (else `invalid-argument`, no scan doc); `expiryDate` must be `YYYY-MM-DD` when present.
- Comparison with the QR owner's record (server-side, authoritative):
  - vendorId: exact after normalization (trim, upper case, same OCR digit swaps as the app).
  - fullName / associationName / businessType: normalize (upper case, non-alphanumerics → single space, trim); match when equal or Levenshtein similarity ≥ 0.85 (tolerates OCR errors). Comma/order: compare the name also with tokens sorted, take the better score.
  - expiryDate: equal ISO date.
  - Each field → `match` | `mismatch` | `unread` (not sent).
- Decision order: tampered → printed vendorId ≠ QR id (QR vendor missing → `not-registered`, else `id-mismatch`) → **any read detail field `mismatch` → `id-mismatch`** (the printed card does not match the QR, so it is treated as unregistered) → existing chain (not-registered → revoked → mismatch → expired → valid).
- Response adds `fieldChecks: { field: 'vendorId'|'fullName'|'associationName'|'businessType'|'expiryDate'; status: 'match'|'mismatch'|'unread' }[]` when `printed` was sent (plus `ownerStatus` for `id-mismatch` as before).
- Scan audit doc stores `printedId` and `fieldChecks` (field + status only; no other printed text).

### App result screen
- `id-mismatch`: red "Unregistered ID Card"; a **comparison list** "On the card" vs status per field (✓ match / ✗ does not match / – not read) with the value read from the card; then "This QR code belongs to" + tappable owner row → Vendor profile (unchanged).
- valid / expired / revoked with `fieldChecks`: a compact "Card details match the QR" list with ✓ per field (– for not read).

### Native build
- New native module → the Android/iOS **development build must be rebuilt** once (`npm run android`). Install with `npx expo install expo-text-extractor`. No edits under `android/` or `ios/`.

### Acceptance criteria (replace AC1, extend AC3/AC6)
- **AC1a** After a CityPass QR is read, the capture step shows the card guide, Capture and Cancel; Cancel resumes QR scanning.
- **AC1b** Capture runs OCR and shows the "Read from card" panel with Vendor ID, Name, Association, Business type, Valid until (or "Not read"); Check is disabled until Vendor ID and Name are read; Retake returns to the capture step. The photo file is deleted after OCR.
- **AC1c** Where OCR is unsupported (web) or after 2 failed reads, "Type the printed ID instead" opens the typed vendor-ID step; it behaves as the original AC1.
- **AC3a** Card fields that differ from the QR owner's record (beyond OCR tolerance) give `id-mismatch` / "Unregistered ID Card" with the per-field comparison and the "belongs to" owner row; matching fields give the normal result with the "Card details match" list.
- **AC6a** The scan doc stores `printedId` and `fieldChecks`; oversize/invalid printed fields are rejected `invalid-argument` with no scan doc; requests with only `printedId` or no printed data behave as before.
- **AC11** Parser and matcher unit tests cover: clean OCR lines, OCR digit swaps, extra/blank lines, missing fields, comma names, small OCR typos (match) and different vendors' details (mismatch). Synthetic data only.

## Amendment B (2026-11-26): auto capture and auto check

- **Request:** "is it possible to remove the capture photo, and check button? Instead, if QR Code is detected, please auto capture and to call the checking?"
- **Flow (Android/iOS with OCR):** when the camera reads a CityPass QR, the app immediately takes the photo of the card front (the QR is printed on it, so the card is in frame), runs OCR, deletes the photo, and — when the Vendor ID and the name were read — calls the check at once and opens the result. No Capture button, no "Read from card" review panel; the result screen's "On the card" list shows what was read.
- **Status while working:** the viewfinder shows "Reading the card…" then the existing checking state; the camera stays mounted, barcode scanning is paused.
- **Unreadable card:** if the Vendor ID or the name is not read, the app retries automatically up to 2 more photos (~0.8 s apart). After 3 unreadable photos it shows a short panel: "Couldn't read the card. Hold it flat in good light, without glare." with **Try again** (repeats the auto capture) and **Type the printed ID instead** (the existing typed step), plus Cancel / Scan again.
- **Unchanged:** non-CityPass QR → Failed at once; web / builds without OCR → typed printed-ID step; server matching; photo deletion after every OCR.
- **AC (replace AC1a / AC1b):**
  - **AC1d** A CityPass QR on a device with OCR leads straight to the result with no button press when the card is readable; the photo is deleted.
  - **AC1e** Unreadable reads retry automatically (3 photos in total), then show Try again / Type the printed ID instead / Cancel; Cancel resumes QR scanning.
  - **AC1f** No Capture button and no review panel remain in the OCR flow.

## Related: card-read-progress (2026-11-30)

- **Trigger change (card-read-progress D3):** the photos of one automatic run are now merged (anchored on the Vendor ID, `src/utils/card-read-progress.ts`). The check is sent as soon as all five printed details are read; a photo with only the Vendor ID and name no longer checks at once. After the last of the 3 photos, a merged reading with at least the Vendor ID and name is still checked (missing fields are `unread` on the server), as in AC1e otherwise.
- The capture panel shows an animated progress bar and a checklist of the details read. Plan: `citypass-portal/docs/features/card-read-progress/feature-plan.md`.

## Related: scan-report-photo (2026-12-01)

- **Photo-box initials:** a card printed without a vendor photo shows the vendor's initials ("JJ") in the photo box. `parseCardText` now drops an initials-shaped line that equals the initials of the other detail lines, and treats an unmatched one in the name position as "name not read". The server's `compareCard` strips the record's own initials for older APKs.
- **Report with photo:** for a reportable result the last captured photo is kept on the phone and sent with the report (base64 in `recordScanAction`, stored at `scan-reports/{scanId}/card.jpg`). Plan: `docs/features/scan-report-photo/feature-plan.md`.
