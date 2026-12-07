# Fix report: scan-report-photo, cycle 2 of 3

- **Date:** 2026-12-01
- **Input:** the "Cycle 2" section of `acceptance-review.md` (D7 major, D8 docs) and the orchestrator's decision on D7. D2 is still waived. D3 to D6 were closed in cycle 1.
- **Rules kept:** no commits or deploys; `citypass-portal/` untouched; dev emulators not stopped (offset ports used); no unrelated reverts.

## D7 (major): a suffix equal to the initials of the name above it was dropped (FIXED)

- **Reproduced:** yes. These 4 cases lost the suffix: `'JUAN REYES\nJR'`, `'JUAN REYES','JR'` (separate block), `'JOSE MARIA REYES\nJR'` and `'SANTIAGO RAMOS\nSR'`. Each new test failed before the fix (7 failing in total, including "JR.", "IV" and "JR" after the business type).
- **Root cause:** after the name, "JR" can be either the photo box for "JUAN REYES" or the suffix of "JUAN REYES JR". The app cannot tell them apart without the record, so the initials match in `matchesNameRun` dropped a real suffix. The server then reported `fullName: mismatch`.
- **Change:** `citypass/src/utils/card-ocr.ts`.
  - Adds `GENERATIONAL_SUFFIXES` (JR, SR, II, III, IV, V, VI). `initialsLetters` strips `.` and `,`, so "JR." and "JR," count. Only the 2-letter ones can be initials-shaped.
  - `matchesNameRun` never matches a suffix that comes **after the name's first line**. Such a line stays in card order, and the server's `stripRecordInitials` decides: it removes the line when the record's name lacks it (it was the photo box) and keeps it when it is the real suffix. The doc comment on `dropPhotoInitials` was updated.
  - **Deviation from the literal "NEVER", to flag:** a suffix-shaped line read **before** the name is still dropped when it matches the name, as before. No suffix is ever printed before a name, so that line can only be the photo box. Keeping it would also break the name-not-read case: R2 currently sends that name as not read (`unread`, and the app asks for another photo). A kept "JR" would be sent as the name and give a red `mismatch`. A test pins this behaviour. If you want "never" applied to leading lines too, say so.
  - JJ is not a suffix, so cases (a) to (g) behave exactly as before.
- **Server:** no code change was needed. In cycle 1, `stripRecordInitials` was changed to skip stripping when the initials are a word of any record field. It already handles every payload the app now sends.
- **Regression tests:**
  - `citypass/src/utils/__tests__/card-ocr.test.ts`: 7 "generational suffix after the name is never dropped" cases (the 4 repros, plus "JR.", "IV" and "JR" after the business type). There is also a test that a photo-box "JR" read before "JUAN REYES" is still dropped, both as its own block and inside the name block. All JJ cases (a) to (g) and the cycle-1 cases pass unchanged.
  - `citypass-backend/functions/test/unit/printed-card.test.ts`: a new describe block, "a kept "JR" after the name (app payloads)", using the exact payloads the app now sends (JR in the name block, at the association's start, or as the business type):
    - Against the record "JUAN REYES" (which lacks JR), all 3 payloads give `match` on every field. This is the orchestrator's server case.
    - Against the record "JUAN REYES JR", the name-block and association payloads give `match`.
    - "SANTIAGO RAMOS SR" gives `match` when the suffix is read and `mismatch` when it is missing.

## D8 (docs): the old fixed `card.jpg` path (FIXED)

- `citypass-backend/README.md`:
  - The ScanDoc `reportPhotoPath` paragraph now gives `scan-reports/{scanId}/<requestId>.jpg` and says it is the source of truth: read the object it names and never build the path.
  - The Storage rules bullet now describes one object per call, with the linked object named by `reportPhotoPath`.
  - The `recordScanAction` row now describes the per-call UUID object, linking it in the transaction, and the best-effort deletion of the unlinked object when the transaction fails (so concurrent reports leave no orphans).
- `implementation-notes.md`:
  - Line 24 (config): `reportPhotoPath(scanId, requestId)`, with `REPORT_PHOTO_FILE` removed in cycle 1.
  - Deviation 6: the race is marked resolved, with how it now works.
  - The device check now points at the object named by `reportPhotoPath`.
  - The one remaining `card.jpg` mention is the historical note about the old name.

## Files changed this cycle

- `citypass/src/utils/card-ocr.ts`
- `citypass/src/utils/__tests__/card-ocr.test.ts`
- `citypass-backend/functions/test/unit/printed-card.test.ts`
- `citypass-backend/README.md`
- `citypass/docs/features/scan-report-photo/implementation-notes.md`

## Command results (this cycle, after all fixes)

| Where | Command | Result |
|---|---|---|
| `citypass/` | `npx jest` | exit 0: 46 suites, 580 tests passed (was 572) |
| `citypass/` | `npx tsc --noEmit` | exit 0 |
| `citypass/` | `npx expo lint --no-cache` | exit 0 |
| `citypass-backend/functions` | `npm run lint` | exit 0 |
| `citypass-backend/functions` | `npm run build` | exit 0 |
| `citypass-backend/functions` | `npm test` | exit 0: 17 files, 322 tests passed (was 316) |
| `citypass-backend/functions` | `npm run test:emulator` | exit 0: 21 files, 500 tests passed (was 494) |

## Still device-only

These are unchanged and need the user's EAS preview APK:
- The JJ card on real ML Kit.
- No image cache left with `cachePolicy="none"`.
- The `ImageManipulator/` and `report-photos/` folders emptied at app start.
- The report photo arriving at the object named by `reportPhotoPath`.
- The viewer's back button and its light and dark appearance.
- An old APK falling back to "Report without photo".
