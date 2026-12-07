PASS

# Acceptance review: scan-report-photo (cycle 1)

- **Date:** 2026-12-01
- **Scope:** `feature-plan.md` Parts 1 and 2 plus Amendment A1 (the photo is sent base64 in `recordScanAction`, and clients cannot write `scan-reports/**`). Also `implementation-notes.md`.
- **Method:** I read the code, read the tests and ran every check myself in this cycle. I also ran scratch probes outside the repo (a Jest test in the session scratchpad, and a Node import of the built `printed-card.js`). There is no `ui-test-report.md`, so I judged the UI ACs from component tests and code. Device-only items are listed at the end.
- **Cycle 1 verdict:** **FAIL**. The verdict rested on one major defect (D1): the OCR initials rule drops real name suffixes, which turns a genuine card into a red `mismatch`. AC3 is NOT MET as a result. Everything else passes or is minor.

## Checks (run this cycle)

| Where | Command | Result |
|---|---|---|
| `citypass/` | `npx jest` | exit 0, 46 suites, 565 tests passed |
| `citypass/` | `npx tsc --noEmit` | exit 0 |
| `citypass/` | `npx expo lint --no-cache` | exit 0, no findings |
| `citypass/` | `npx expo export --platform web` (output to the scratchpad) | exit 0 |
| `citypass/` | `npx expo install --check` | **exit 1**: `expo ~58.1.0`, `@expo/ui`, `expo-file-system`, `expo-glass-effect`, `expo-image`, `expo-router`, `expo-splash-screen`, `jest-expo`. Nothing reported for `expo-image-manipulator`. These look pre-existing (see D2). |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm test` | exit 0, 17 files, 314 tests passed |
| `citypass-backend/functions` | `npm run test:emulator` (offset ports from `firebase.test.json`) | exit 0, 21 files, 491 tests passed |

## Criteria

| ID | Status | Evidence |
|---|---|---|
| AC1 OCR "JJ" orders (a)–(f) | MET | `src/utils/card-ocr.ts:166-218` (`isInitialsShaped`, `placeholderInitials`, `dropPhotoInitials`). Tests are in `card-ocr.test.ts`. My probe of (b) gave the exact expected reading. |
| AC2 name not read (g) | MET | R2 at `card-ocr.ts:216`. Covered by `card-ocr.test.ts` and the merge test in `card-read-progress.test.ts`. My probe gave `fullName: null`. |
| AC3 no false drops | **NOT MET** | "ICE" and an unmatched "TV" are kept. But a wrapped "JR" suffix is kept only when no other run of detail lines happens to produce "JR". The test at `card-ocr.test.ts:395` passes because its business type is "DRY GOODS". With `['JUAN DELA CRUZ\nJR','PLAZA SUGBO VENDORS ASSOCIATION','RICE']` the parser returns `fullName: "JUAN DELA CRUZ"` and drops "JR", and the server `compareCard` then gives **`fullName: mismatch`** (probe against the built `lib/lib/printed-card.js`). This contradicts the plan's claim that the rule "fails safe". See D1. |
| AC4 server mirror | MET | `functions/src/lib/printed-card.ts:222-262` (`recordInitials`, `stripRecordInitials`). Tests are in `test/unit/printed-card.test.ts`. My probe of the old-APK shifted payload gave all `match`. |
| AC5 status gating | MET | `scan-status.ts:146`. App test at `scan-status.test.ts:160-166`; backend test at `test/unit/scanner.test.ts:102-106,183-184`. Both lists are the same 5 statuses. |
| AC6 retention store | MET | `src/utils/report-photo-store.ts`. `report-photo-store.test.ts` covers candidate/preferred, attach, failed adopt, deferred release, retain cancelling the release, attach after release, consume and clear. |
| AC7 scanner | MET (Jest) | `ScannerScreen.tsx:82-115,148-166,209-220`. Tests at `ScannerScreen.test.tsx:329-449`: valid and expired keep nothing; all 5 reportable statuses keep exactly one photo; Cancel; typed fallback; parallel non-CityPass photo; no photo field in history and no upload. |
| AC8 result UI visibility | MET | `ResultActions.tsx` (`hasPhoto`, `view-photo`, `photo-helper`) and `ScanResultScreen.tsx:54-55`. Tests: `ResultActions.test.tsx:46-79` and `ScanResultScreen.test.tsx:302`. |
| AC9 report with photo (under A1) | MET | `scans.firebase.ts:88-110` sends `{ scanId, action, reportPhoto: { contentType: 'image/jpeg', data } }` and always calls `cleanup()`. `errors.ts:59-70` handles the mapping. Tests: `scans.firebase.test.ts:156-189`, `firebase-errors.test.ts:48`, `report-jpeg.test.ts`, and `ScanResultScreen.test.tsx:320,327` (busy state "Sending report with photo…", done label "· with photo", local file deleted). The upload percentage and Storage path were removed by A1. |
| AC10 errors and retry | MET | `upload` shows "Retry report" with a `role=alert` message. `photo-rejected` shows "Report without photo". `not-authorized` signs out. Tests: `ResultActions.test.tsx:81-99` and `ScanResultScreen.test.tsx:360,373`. The done state blocks a second report. "Retry skips re-upload" no longer applies: under A1 there is one call. |
| AC11 viewer | MET (Jest) | `ReportPhotoViewer.tsx`: core `Modal`, `onRequestClose`, image role and label, status icon/title/label, time, privacy note, the `onError` gone-state, and theme tokens only. Tests: `ReportPhotoViewer.test.tsx:34-68` (44 pt Close; light and dark) and `ScanResultScreen.test.tsx:392`. |
| AC12 Storage rules (under A1) | MET | `citypass-backend/storage.rules`: `scan-reports/{allPaths=**}` allows read with `isAdmin()` and never allows write, with no `firestore.get`. Test `rules.test.ts:269-305` (no client can create, overwrite or delete, including Super Admin; admin and expanded Super Admin can read; `{superAdmin}` alone, scanners, plain users and anonymous users cannot). The emulator suite passed this cycle, including the `vendor-photos` tests. |
| AC13 callable (under A1) | MET | `record-scan-action.ts`: shape check (`invalid-argument`), then `assertCanRecord` (ownership, already-recorded, status), then `decodeReportPhoto` (length cap before decode, strict padded base64, 1 B to 2 MB, `FF D8 FF`), then the Admin SDK write (`unavailable` on failure), then the transaction re-check plus `reportPhotoPath`. Tests: `callables.test.ts:1054-1160` (stored bytes and path, 2 MB accepted, PNG/oversize/non-base64/empty rejected with `report-photo-invalid` and nothing written, ownership checked before the photo, no-photo call unchanged). |
| AC14 gates | **NOT MET (waivable)** | All 7 commands pass and the web export builds. `npx expo install --check` exits 1 on version drift that this feature did not add (D2). The EAS APK confirmation is device-only and pending the user. |
| AC15 privacy | MET (Jest + code) | No upload without Report (`ScannerScreen.test.tsx:449`, `scans.firebase.test.ts:156`). `ScanResult` has no photo field. No `console` of URIs. Cleanup paths: `RootNavigator.tsx:80-84` sweeps at start; `use-scan-history.tsx:32` calls `clear()` on owner change and sign-out; `consume` runs after a report; `release` runs when leaving the screen; there is a temp-file `cleanup()`. Fixtures are synthetic. The residual image-cache risk is D3. |

## Defects

1. **[major] `citypass/src/utils/card-ocr.ts:190-218` (`matchesSomeRun` / `dropPhotoInitials`): R1 drops real 2-letter lines that are not the photo-box initials.**
   - **Cause:** R1 matches the initials of *any* contiguous run of the other detail lines, including runs that span name, association and business type. A run's "initials" are the first letter of its first line plus the first letter of its last line's last word. So a name suffix such as `JR`, `SR`, `II` or `IV` is dropped whenever the name's first letter and the business type's last word happen to fit. Repro: `[ID, 'JUAN DELA CRUZ\nJR', 'PLAZA SUGBO VENDORS ASSOCIATION', 'RICE', …footer]` gives `fullName: "JUAN DELA CRUZ"`. Against the record "JUAN DELA CRUZ JR", `compareCard` returns `fullName: mismatch`, so a genuine card shows red. The same applies to `'ISIDRO SANTOS\nIV' … 'VEGETABLES'`. The 2-letter business-type drop is also wider than the documented "equals the name's initials". For example, "TV" is dropped for name "TOMAS REYES" plus association "CARBON VENDORS". That case does fail safe (`unread`).
   - **Expected fix:** only compare against runs that could be the printed name. Use runs of the other lines that start at the first non-initials detail line (the name start) and do not extend past the candidate line's own position when the candidate comes after the name. In practice that is the name block, or the first 1–2 lines that follow a leading initials line. Never allow a run that includes the association or business type when the candidate follows the name.
   - **Regression tests to add:** the `JR`+`RICE` and `IV`+`VEGETABLES` cases keep the suffix. The (a)–(g) JJ cases still pass.
2. **[minor, pre-existing] `citypass/package.json`: `npx expo install --check` reports 8 outdated packages.** AC14 requires no mismatch. None of them is `expo-image-manipulator`, and the drift is from a newer `expo ~58.1.0`. **Expected:** the orchestrator either waives this item for this feature, or runs `npx expo install --fix` in a separate change before release (the developer already lists it as a follow-up).
3. **[minor, privacy] `citypass/src/screens/scanner/ScanResult/ReportPhotoViewer/ReportPhotoViewer.tsx:77`:** `expo-image` `Image` uses the default cache policy. On Android, Glide may keep a disk-cached copy of a local file after the store deletes the original. That would break D3 ("deleted when the result is left") and would survive sign-out. **Expected fix:** `cachePolicy="none"` (supported by the installed expo-image types), or at least `"memory"`. Confirm on the device.
4. **[minor] `citypass-backend/functions/src/scans/record-scan-action.ts:131-147`:** the photo is written before the transaction. With two concurrent reports, the losing request can overwrite `card.jpg` after the winner's transaction has linked it. The deviation note documents this. The linked file can then differ from what the winning request sent. **Expected fix (optional):** write to a per-request object name (for example `card-<random>.jpg`) and link that path in the transaction. Alternatively, save with `preconditionOpts: { ifGenerationMatch: 0 }` and treat a precondition failure as already-recorded.
5. **[nit] `citypass/src/utils/report-photo-store.ts:55,142`:** the `released` set grows by one scan ID per result for the whole session and is only emptied by `clear()`. This is harmless at about 50 scans per session. Optionally prune entries older than the current slot.
6. **[nit] Temp file after a crash:** if the app is killed between `saveAsync` and `cleanup()`, the resized JPEG stays in the manipulator's cache folder, which `sweep()` does not cover. Optionally sweep that folder too, or save into `Paths.cache/report-photos/`.

## Security and error-handling review (summary)

- **Callable:** auth comes first (`requireStaff`). Validation is strict: no extra keys, `contentType` must be `image/jpeg`, and base64 must be padded, use the standard alphabet and be a multiple of 4. The length cap (`ceil(2 MB/3)*4`) runs before `Buffer.from`. The decoded size and the JPEG magic bytes are checked. Ownership and status are checked before any photo work, so a non-owner never learns anything about the photo. The transaction re-check prevents a double record. A write failure gives `unavailable` and leaves the scan unreported. The log line has only the scanId and the error message. One limit: the JSON body is parsed before the cap, so the bound there is the platform's request-size limit. That is acceptable.
- **Storage rules:** `scan-reports/**` is closed to every client write and readable only with the `admin` claim. `superAdmin` alone is denied, which matches the existing tiers.
- **App:** `prepareReportJpeg` loads the native module optionally, so an old APK gives `photo-rejected` and offers "Report without photo" instead of crashing. Re-encoding through image-manipulator also strips EXIF. Every async path catches its errors. The parallel non-CityPass photo uses `.catch(() => null)`.
- **Privacy:** the photo is uploaded only from `ResultActions.record`. It is deleted on consume, release, attach for a valid or expired result, a stale run, Cancel, unmount, sign-out or user change, and by the app-start sweep. The remaining gaps are D3 and D6.
- **OCR false-drop risk:** D1 is the material risk. Dropping a business type is fail-safe (`unread`). Dropping a name suffix is not.

## Scope

- Files outside the plan's list are all justified by A1 or are supporting tests: `src/services/report-photos.ts` (new instance module), `src/services/__tests__/report-jpeg.test.ts`, `src/services/__tests__/report-photo-files.test.ts`, `ResultActions/index.ts`, and the `Scanner/__tests__/CardCapture.test.tsx` updates (deviation 7).
- Not touched, as planned: `firestore.rules`, `citypass-portal/`, and `android/`/`ios/`. Found by an mtime scan, because the repository has no committed baseline to diff against.
- Dropped because of A1: `firebase/storage.ts` `uploadReportBytes` and `uploadReportPhoto`.

## Device-only (pending the user's EAS preview APK; a new build is required for `expo-image-manipulator`)

- The JJ card reads correctly on a real ML Kit run, and the parallel photo for a non-CityPass QR works with the real camera without delaying the result.
- A report with a photo reaches `scan-reports/{scanId}/card.jpg` at the expected size, and photo orientation is preserved after resizing.
- The viewer modal: slide animation, the Android back button, the translucent status bar, and the image rendering in light and dark mode.
- File deletion on the device: the camera cache, `report-photos/`, the manipulator temp file and the expo-image cache (D3).
- An older APK without the module shows "Report without photo" rather than crashing.

---

# Cycle 2 (after fix cycle 1)

- **Date:** 2026-12-01
- **Input:** `fix-report-cycle-1.md`. I re-ran every check myself, read each fix, and re-probed both the app OCR parser (a scratch Jest test outside the repo) and the built backend `compareCard` (`lib/lib/printed-card.js`).
- **Waiver:** D2 (`expo install --check` drift) is pre-existing and was waived by the orchestrator. AC14 is judged on the other gates.
- **Cycle 2 verdict: FAIL.** D1 was only partly fixed. A narrower case of the same false-red result remains (D7, major).

## Checks (cycle 2)

| Where | Command | Result |
|---|---|---|
| `citypass/` | `npx jest` | exit 0, 46 suites, 572 tests passed |
| `citypass/` | `npx tsc --noEmit` | exit 0 |
| `citypass/` | `npx expo lint --no-cache` | exit 0, no findings |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm test` | exit 0, 17 files, 316 tests passed |
| `citypass-backend/functions` | `npm run test:emulator` (offset ports) | exit 0, 21 files, 494 tests passed |

## Re-verification of the cycle 1 defects

| Defect | Status | Evidence |
|---|---|---|
| D1 OCR false drop | **Partly fixed** | `matchesNameRun` (`card-ocr.ts:202-230`) now only uses runs that start at the name. The reported cases now read correctly: `JUAN DELA CRUZ\nJR`+`RICE` gives "JUAN DELA CRUZ JR", `ISIDRO SANTOS\nIV`+`VEGETABLES` gives "ISIDRO SANTOS IV", and `TOMAS REYES`/`CARBON VENDORS`/`TV` keeps "TV". The server gives `match` for these, and also for "JR" moved into the association. All JJ orders (a) to (g) still read correctly in my probe. The residual case is D7. |
| D1 server (`stripRecordInitials`) | Fixed | `printed-card.ts`: nothing is stripped when the initials are a word of any record text field. Probes: old-APK `"JJ"` shifted payload gives `match`. `"JJ JOEL JELMANI"` gives `match`. Another vendor's name gives `mismatch`. A kept photo-box `JR` after "JOSE RIZAL" is stripped and gives `match`. |
| D3 image cache | Fixed (device check pending) | `ReportPhotoViewer.tsx:81` sets `cachePolicy="none"`, and a test asserts it. |
| D4 concurrent overwrite | Fixed | `reportPhotoPath(scanId, randomUUID())`. A failed transaction deletes the request's unlinked object (best effort, and it never masks the original error). The emulator test with 4 parallel calls checks for exactly 1 winner, the winner's bytes linked and no orphans. Rejected calls leave no object. Storage rules still cover `scan-reports/**`. |
| D5 `released` set growth | Fixed | `report-photo-store.ts:34,149-151` keeps at most 20 IDs (LRU), and there is a test. |
| D6 manipulator temp file | Fixed | `report-jpeg.ts` deletes the file right after `saveAsync`. `sweep()` also deletes `Paths.cache/ImageManipulator`. Both are tested. |

## Regressions checked

- I found no failing tests and no changes in behaviour outside the fixed areas. The AC13 emulator tests are stricter now (they check for no object under the prefix).
- The app never reads the Storage object name, and the portal does not read it either (per the fix report; the app side I confirmed by grep).
- The backend README is out of date. See D8.

## Criteria changed from cycle 1

| ID | Status | Evidence |
|---|---|---|
| AC3 | **NOT MET** | The cycle 1 counterexamples are fixed, but a wrapped suffix is still dropped when the name above it has initials equal to the suffix (D7). |
| AC13 | MET | The photo now goes to a per-request object, `scan-reports/{scanId}/<uuid>.jpg`. `reportPhotoPath` links it. Everything else is as in cycle 1. |
| AC14 | MET (D2 waived) | All 7 gates pass. The EAS APK check is device-only. |
| Others | MET | Unchanged from cycle 1, and re-checked by the full test runs above. |

## Open defects (cycle 2)

7. **[major] `citypass/src/utils/card-ocr.ts:202-230` (`matchesNameRun`, the branch for a candidate after the name): a name suffix is still dropped when its letters equal the initials of the name lines above it.**
   - **Repro (app probe):** these all lose the suffix:
     - `['JUAN REYES\nJR', 'PLAZA SUGBO VENDORS ASSOCIATION', 'RICE']` gives `fullName: "JUAN REYES"`.
     - `['JUAN REYES', 'JR', …]` as a separate block gives the same result.
     - `'JOSE MARIA REYES\nJR'` gives "JOSE MARIA REYES".
     - `'SANTIAGO RAMOS\nSR'` gives "SANTIAGO RAMOS".
   - **Server result:** `compareCard` against the record "JUAN REYES JR" gives **`fullName: mismatch`**, so a genuine card shows red. That record's own photo-box initials are "JJ", so "JR" can only be the suffix.
   - **Why the rule fails here:** after the name, the app cannot tell a photo box from a suffix (JR for "JUAN REYES" versus the suffix of "JUAN REYES JR"). The server can, because it knows the record.
   - **Expected fix:** never drop an initials-shaped line that comes after the name's first line. That covers both the name block and later blocks, or at least generational suffixes (`JR`, `SR`, `II`, `IV`, `VI`…). Leave such lines in card order and rely on the server's `stripRecordInitials`, which removes the real photo-box initials (I verified that "JOSE RIZAL JR" against the record "JOSE RIZAL" gives `match`).
   - **AC1 impact:** cases (c) "JJ" between the name and the association, and (d) "JJ" after PEARL, require the app to drop "JJ" after the name. AC1 can be kept by narrowing the change to the suffix list, or by dropping after the name only when the candidate's letters do **not** form a generational suffix.
   - **Tests to add:** the four repros above keep the suffix. The cases (a) to (g) are unchanged.
8. **[minor, docs] `citypass-backend/README.md:56,108,139`:** these lines still describe `scan-reports/{scanId}/card.jpg` and a single fixed path. **Expected fix:** document `scan-reports/{scanId}/<requestId>.jpg`, say that the scan doc's `reportPhotoPath` is the source of truth, and mention the cleanup of unlinked photos. `implementation-notes.md` lines 24, 89 and 111 also describe the old path and race and should be updated by the developer.

D2 is waived. D3 to D6 are closed.

## Device-only (unchanged, pending the user's EAS preview APK)

- The JJ card on real ML Kit.
- No image cache left behind with `cachePolicy="none"`.
- `ImageManipulator/` and `report-photos/` emptied at app start.
- A report photo arriving at `scan-reports/{scanId}/<uuid>.jpg`, with the right orientation.
- The viewer's back button and its appearance in light and dark mode.
- An old APK falling back to "Report without photo".

---

# Cycle 3 (after fix cycle 2)

- **Date:** 2026-12-01
- **Input:** `fix-report-cycle-2.md`, and the orchestrator's accepted decision on suffixes. Generational suffixes (JR, SR, II, III, IV, V, VI) are never dropped after the start of the name. A suffix-shaped line before the name is still treated as the photo box when it matches the name's initials.
- **Method:** I re-ran every gate myself. I re-probed the app parser (scratch Jest test outside the repo) and the built backend `compareCard`, covering the D7 cases and every earlier false-drop and JJ case. I also re-read the code and the docs.
- **Waiver:** D2 is still waived by the orchestrator.
- **Verdict: PASS.** All 15 ACs are MET (AC14 with D2 waived). No critical or major defect is open. Some items are device-only (listed below).

## Checks (cycle 3)

| Where | Command | Result |
|---|---|---|
| `citypass/` | `npx jest` | exit 0, 46 suites, 580 tests passed |
| `citypass/` | `npx tsc --noEmit` | exit 0 |
| `citypass/` | `npx expo lint --no-cache` | exit 0, no findings |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm test` | exit 0, 17 files, 322 tests passed |
| `citypass-backend/functions` | `npm run test:emulator` (offset ports) | exit 0, 21 files, 500 tests passed |

## D7 re-verification (`card-ocr.ts` `GENERATIONAL_SUFFIXES` and `matchesNameRun`)

The code matches the orchestrator's decision. A suffix after the name start returns no match, so it is kept in card order. A leading line still uses the name-run match.

**App probe results:**

| Case | Result |
|---|---|
| `'JUAN REYES\nJR'` | "JUAN REYES JR" |
| `'JOSE MARIA REYES\nJR'` | "JOSE MARIA REYES JR" |
| `'SANTIAGO RAMOS\nSR'` | "SANTIAGO RAMOS SR" |
| `'JUAN REYES','JR'` (separate block) | name "JUAN REYES", association "JR PLAZA …" |
| Leading `'JR'` before `'JUAN REYES'` | dropped as the photo box (intended) |

**Server probe results** (built `compareCard`):

| Record | Payload | Result |
|---|---|---|
| "JUAN REYES JR" | JR in the name | all `match` |
| "JUAN REYES JR" | JR at the association's start | all `match` |
| "JUAN REYES" (JR was the photo box) | JR in the name | all `match` |
| "JUAN REYES" | JR in the association | all `match` |
| "JUAN REYES" | JR as the business type | all `match` |
| "JOSE MARIA REYES JR" | its own reading | `match` |
| "SANTIAGO RAMOS SR" | its own reading | `match` |
| "JUAN REYES JR" | suffix missing | `mismatch` (correct) |
| "PEDRO CRUZ" | another vendor's name | `mismatch` (correct) |

**Earlier probes, re-run:**

| Case | Result |
|---|---|
| `JUAN DELA CRUZ\nJR` with `RICE` | kept, server `match` |
| `JUAN DELA CRUZ`,`JR` (separate block) | server `match` |
| `ISIDRO SANTOS\nIV` with `VEGETABLES` | kept, server `match` |
| `TV` after `TOMAS REYES`/`CARBON VENDORS` | kept, server `match` |
| `ICE` | kept |
| JJ orders (a) to (g), including spaced "J J" and JJ after PEARL | JOEL JELMANI read correctly, no "JJ" in any field |
| (g) | `fullName: null` |
| Old-APK `"JJ"` shifted payload | server `match` |
| `MG` before a wrapped "MARIA VICTORIA"/"GALLARDO" | dropped; the server re-split handles the wrap |

**Known limit (not a regression, not a defect):** if ML Kit returns a *real* suffix out of card order, after the business type (record "JUAN REYES JR", payload businessType "JR"), the server gives `mismatch`. This happens because the word is not next to the name, so the re-split cannot move it back. Any word read out of card order gave the same result before this feature. The app now passes the line through instead of dropping it, which is the safer choice. Real camera reads on the device will show how often ML Kit returns this ordering.

## D8 re-verification

- `citypass-backend/README.md:56,109-110,141` now describe `scan-reports/{scanId}/<requestId>.jpg`, the scan doc's `reportPhotoPath` as the source of truth, one object per call, and deletion of unlinked objects.
- `implementation-notes.md:24` is updated.
- No `card.jpg` path remains in `functions/src`, `storage.rules` or the app `src/`. **Closed.**

## Regressions

None found.
- All the JJ (a) to (g) cases and the cycle 1 and cycle 2 regression tests pass.
- The D3 to D6 fixes are still in place: `cachePolicy="none"`, per-request objects with unlinked deletion, the 20-ID `released` cap, and the temp-file delete plus the `ImageManipulator/` sweep. The full suites above cover them.
- Files changed this cycle are limited to `card-ocr.ts` and its test, `printed-card.test.ts`, the README and `implementation-notes.md`. That matches the fix report.

## Final criteria (cycle 3)

| ID | Status |
|---|---|
| AC1, AC2 | MET (probes and `card-ocr.test.ts`) |
| AC3 | **MET**: ICE, wrapped and separate-block JR, SR, IV and unmatched TV are kept (D1 and D7 fixed) |
| AC4 | MET (server probes and `printed-card.test.ts`) |
| AC5 to AC13 | MET (unchanged since cycle 2; AC13 uses the per-request object path) |
| AC14 | MET (all gates pass; D2 waived; the EAS APK check is pending with the user) |
| AC15 | MET |

## Open defects

None at critical, major or minor level. D1 and D3 to D8 are closed. D2 is waived (pre-existing `expo install --check` drift; run `npx expo install --fix` in a separate change).

## Device-only (pending the user's new EAS preview APK)

- The JJ card on real ML Kit, including how often a suffix comes back out of card order.
- No image cache left behind with `cachePolicy="none"`.
- `report-photos/` and `ImageManipulator/` emptied at app start.
- A report photo arriving at the object named by `reportPhotoPath`, with the right orientation.
- The viewer's Android back button and its light and dark appearance.
- An older APK without `expo-image-manipulator` falling back to "Report without photo".
