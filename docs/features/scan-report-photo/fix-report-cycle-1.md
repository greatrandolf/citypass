# Fix report: scan-report-photo, cycle 1 of 3

- **Date:** 2026-12-01
- **Input:** `acceptance-review.md` (FAIL, defects D1 to D6). There is no `ui-test-report.md`.
- **Scope:** D1, D3, D4, D5 and D6. D2 (`expo install --check` drift) is pre-existing and was waived by the orchestrator, so `--fix` was not run. Nothing in `citypass-portal/` was touched. No commits and no deploys. The dev emulators were left running; the emulator suite used the offset ports in `firebase.test.json`.

## D1 (major): the OCR initials rule dropped real 2-letter name suffixes (FIXED)

- **Reproduced:** yes, with the reviewer's probe. `['JUAN DELA CRUZ\nJR', 'PLAZA SUGBO VENDORS ASSOCIATION', 'RICE']` gave `fullName: "JUAN DELA CRUZ"`. The same happened for `IV` with `VEGETABLES`, and for `TV` after `TOMAS REYES` and `CARBON VENDORS`.
- **Root cause (app):** `matchesSomeRun` compared an initials-shaped line with the placeholder initials of *any* contiguous run of the other detail lines. That includes runs that span the name, the association and the business type, such as "JUAN … RICE", which gives "JR". So a real suffix was treated as the photo-box initials.
- **Change (app):** `citypass/src/utils/card-ocr.ts`. `matchesSomeRun` is replaced by `matchesNameRun`. A run always starts at the name's first line (`nameStart`, the first other detail line that is not initials-shaped), and it never spans the association or the business type:
  - When the candidate comes **before** the name (the photo box was read first), the run is the name's first 1 or 2 lines (`MAX_NAME_LINES = 2`). The name may wrap, including across ML Kit blocks.
  - When the candidate comes **after** the name's first line, the run is a prefix of the name's own ML Kit block that ends before the candidate.
  - R2 (unmatched initials in the name position) is unchanged. The header and `dropPhotoInitials` doc comments were updated.
- **Root cause (server, same flaw class):** `stripRecordInitials` in `compareCard` kept the initials word only in the field whose *own* record value contains it. But `textStatuses` moves words across the three fields. Take a record "ISIDRO SANTOS II": its initials are "II". If the suffix was read at the start of the association line, it was stripped there, and the name became `mismatch`. **Reproduced** with a failing unit test.
- **Change (server):** `citypass-backend/functions/src/lib/printed-card.ts`. When the initials are a word of *any* of the record's name, association or business type, nothing is stripped. The doc comment was updated. The derivation of the initials and the security property are unchanged: a card printed with another vendor's name still gets `mismatch`. **Trade-off:** an old APK sending "JJ" for a record whose business type is literally "JJ SNACKS" is no longer stripped. Current APKs drop the "JJ" on the device anyway.
- **Regression tests:**
  - `citypass/src/utils/__tests__/card-ocr.test.ts`, in "must keep (AC3)". 5 new tests failed before the fix and pass after it:
    - Wrapped `JR` with `RICE` keeps "JUAN DELA CRUZ JR".
    - `JR` as its own block keeps "JR" in card order, at the association's start, where the server re-split handles it.
    - Wrapped `IV` with `VEGETABLES` keeps "ISIDRO SANTOS IV".
    - `TV` after `TOMAS REYES` and `CARBON VENDORS` is kept.
    - "JJ" for "JUAN DELA CRUZ JR" is still dropped, both leading and trailing.

    All JOEL JELMANI cases (a) to (g), the spaced and punctuated variants, the wrapped-name "JS" case and the known-limit "TOMAS VILLA"/"TV" case pass unchanged. The reviewer's scratch probe now gives the expected readings.
  - `citypass-backend/functions/test/unit/printed-card.test.ts`. "ISIDRO SANTOS II" with the suffix read in the association line failed before the fix and passes after it. "JR" with "RICE" passes in four variants: full name, leading "JJ", "JR" moved to the association, and "JR" missing, which must stay a mismatch.

## D3 (minor, privacy): the viewer could keep a cached copy of the photo (FIXED)

- **Reproduced:** by code and test. `Image` used the default `cachePolicy`, which is `'disk'` per the installed `expo-image` 58.0.18 `Image.types.d.ts:250`. The device-side effect (a Glide or SDWebImage disk copy) cannot be observed in Jest.
- **Root cause:** a disk-cached copy can outlive the store's deletion of the local file.
- **Change:** `ReportPhotoViewer.tsx` now sets `cachePolicy="none"`. `'none'` is a valid member of the prop type.
- **Regression test:** `ReportPhotoViewer.test.tsx` asserts `cachePolicy === 'none'`. It failed before the fix and passes after it. Device confirmation is still pending with the user's APK.

## D4 (minor): a concurrent losing report could overwrite the linked photo (FIXED)

- **Reproduced:** yes. A new emulator test sends 4 concurrent reports with different photo sizes, over 4 scans. On the old code the linked `card.jpg` held 3072 bytes while the winning request had sent 2560.
- **Root cause:** every request wrote to the same `scan-reports/{scanId}/card.jpg` *before* the transaction. A losing request could finish its write after the winner had linked the path.
- **Change:**
  - `config.ts`: `reportPhotoPath(scanId, requestId)` now returns `scan-reports/{scanId}/{requestId}.jpg`. `REPORT_PHOTO_FILE` was removed (it had no other users).
  - `record-scan-action.ts`: each request writes to its own path, with `requestId = randomUUID()`. The transaction links that path. If the transaction fails (already recorded, wrong status, and so on), `deleteUnlinkedPhoto` deletes this request's object (best effort with `ignoreNotFound`, logs a warning, never masks the original error) and rethrows.
  - `types.ts`: doc comment updated.
  - `storage.rules`: only the comment changed. `scan-reports/{allPaths=**}` already covers the new names: admins can read, no client can write.
  - I did not use `ifGenerationMatch: 0`, because a retry after a failed transaction would then hit the existing object.
- **Regression tests:**
  - `test/emulator/callables.test.ts`, the new test "concurrent reports with different photos". It checks that exactly 1 request returns ok and 3 return `failed-precondition`, that the linked bytes equal the winner's bytes, and that the only object under the scan's prefix is the linked one (no orphans). It failed before the fix and passes after it.
  - Existing AC13 tests were adapted to the new object name. They now check that the path matches `scan-reports/{scanId}/<uuid>.jpg`, and that rejected or non-owner calls leave **no** object under the prefix, which is stricter than before.
  - `test/emulator/rules.test.ts` uses a request-ID object name, and still asserts that `card.jpg` cannot be written.
  - `test/unit/scanner.test.ts` covers the new path format.
- **Follow-up for docs:** `implementation-notes.md` (lines 24, 89 and 111) still mentions `card.jpg` and the documented race. Those notes belong to the developer and were left as they are. The on-device check should now look for `scan-reports/{scanId}/<uuid>.jpg`. The portal does not read this path (confirmed by grep), and admins should use the scan doc's `reportPhotoPath`.

## D5 (nit): the `released` set grew for the whole session (FIXED)

- **Reproduced:** by code. Every release added an ID, and only `clear()` emptied the set.
- **Change:** `report-photo-store.ts` adds `MAX_RELEASED_IDS = 20`. The set is kept in insertion order and the oldest ID is evicted on overflow. A re-released ID moves to the newest position.
- **Regression test:** `report-photo-store.test.ts`. After releasing 25 IDs, late photos for the 20 most recent are still deleted at once, and the oldest ID is forgotten. It includes a guard so it cannot pass vacuously. It failed before the fix and passes after it.

## D6 (nit): the manipulator temp file could survive a killed app (FIXED)

- **Reproduced:** by code. `prepareReportJpeg` kept the resized file until the caller's `cleanup()` ran after the network call. `sweep()` only covered `report-photos/`.
- **Location:** `expo-image-manipulator` writes to `<cache>/ImageManipulator/` on both platforms (Android `FileUtils.kt:10`, iOS `ImageManipulatorUtils.swift:141`). The app uses the manipulator only for this resize.
- **Change:**
  - `firebase/report-jpeg.ts`: the file is deleted right after `saveAsync`, before returning, because the bytes are already in memory as base64. `cleanup()` stays for callers and is now a harmless repeat.
  - `report-photo-files.ts`: `sweep()` also deletes `Paths.cache/ImageManipulator`. Each folder is deleted best effort, so one failure does not skip the other.
- **Regression tests:**
  - `report-jpeg.test.ts`: the temp file is deleted before `prepareReportJpeg` returns. It failed before the fix and passes after it.
  - `report-jpeg.test.ts`: a new test checks that a failed save deletes nothing and still releases the image and the context.
  - `report-photo-files.test.ts`: the sweep removes both folders, skips missing ones and never throws. It failed before the fix and passes after it.

## D2 (waived)

This is pre-existing `npx expo install --check` drift. It was not changed, as the orchestrator instructed.

## Files changed

- `citypass/src/utils/card-ocr.ts`, `citypass/src/utils/__tests__/card-ocr.test.ts`
- `citypass/src/screens/scanner/ScanResult/ReportPhotoViewer/ReportPhotoViewer.tsx` and `__tests__/ReportPhotoViewer.test.tsx`
- `citypass/src/utils/report-photo-store.ts`, `citypass/src/utils/__tests__/report-photo-store.test.ts`
- `citypass/src/services/firebase/report-jpeg.ts`, `citypass/src/services/report-photo-files.ts`, `citypass/src/services/__tests__/report-jpeg.test.ts`, `citypass/src/services/__tests__/report-photo-files.test.ts`
- `citypass-backend/functions/src/lib/printed-card.ts`, `citypass-backend/functions/test/unit/printed-card.test.ts`
- `citypass-backend/functions/src/lib/config.ts`, `citypass-backend/functions/src/lib/types.ts` (comment only), `citypass-backend/functions/src/scans/record-scan-action.ts`
- `citypass-backend/storage.rules` (comment only), `citypass-backend/functions/test/emulator/callables.test.ts`, `citypass-backend/functions/test/emulator/rules.test.ts`, `citypass-backend/functions/test/unit/scanner.test.ts`

## Command results (this cycle, after all fixes)

| Where | Command | Result |
|---|---|---|
| `citypass/` | `npx jest` | exit 0: 46 suites, 572 tests passed (was 565) |
| `citypass/` | `npx tsc --noEmit` | exit 0 |
| `citypass/` | `npx expo lint --no-cache` | exit 0, no findings |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm test` | exit 0: 17 files, 316 tests passed (was 314) |
| `citypass-backend/functions` | `npm run test:emulator` | exit 0: 21 files, 494 tests passed (was 491) |

## Still device-only

These need the user's EAS preview APK: the JJ card on real ML Kit; no image cache left behind with `cachePolicy="none"`; `<cache>/ImageManipulator` emptied at start; and a report photo arriving at `scan-reports/{scanId}/<uuid>.jpg`.
