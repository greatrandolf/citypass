RELEASE READY

# Release report: printed-id-match (re-review after fix cycles 1-3)

- Date: 2026-11-26
- Reviewer: release-reviewer. This is a read-only review, and I ran every check below myself this cycle, one at a time.
- Inputs: feature-plan.md (AC1-AC11, AC1a-c, AC3a, AC6a), ui-test-report.md, review-report.md (PASS, 22:48, covers fix cycles 1-2 and the cycle-3 `text-recognition.ts` change), the previous release-report.md (NOT READY: AC10 contact number in the association-import plan; D2/D3 not re-reviewed), fix-report.md (cycles 1, 2, 3).

Verdict: RELEASE READY. All nine checklist items pass. Both blockers from the previous release report are resolved. No jest flake happened in the sequential runs, so no re-run was needed.

## Checks

| # | Check | Command (cwd) | Exit | Result |
|---|---|---|---|---|
| 1a | Scanner app tests | `npx jest` (citypass) | 0 | 27 suites / 301 tests passed. Ran twice. In the first run the exit code was not captured (zsh pipe), so I re-ran it with the exit captured. Both runs were all green |
| 1b | Portal tests | `npx jest` (citypass-portal) | 0 | 44 suites / 407 tests passed. Jest printed its "worker failed to exit gracefully" warning, which is not a failure |
| 1c | Backend unit tests | `npm test` (citypass-backend/functions) | 0 | 10 files / 196 tests passed |
| 1d | Backend emulator tests | `npm run test:emulator` (citypass-backend/functions) | 0 | 12 files / 306 tests passed. All `firebase.test.json` ports (19099, 18080, 19150, 19199, 15001, 14400, 14500, 19299, 19499) were free before the run. The dev emulators (9099/8080/9199/5001/4000/4400) and Metro (8083) were listening before and after, and I did not touch them. The `qr-public-key.dev.pem` hash was the same before and after |
| 2a | Scanner typecheck | `npx tsc --noEmit` (citypass) | 0 | clean |
| 2b | Portal typecheck | `npx tsc --noEmit` (citypass-portal) | 0 | clean |
| 3a | Scanner lint | `npx expo lint` (citypass) | 0 | clean |
| 3b | Backend lint | `npm run lint` (citypass-backend/functions) | 0 | clean |
| 3c | Backend build | `npm run build` (citypass-backend/functions) | 0 | clean |
| 3d | Web export (AC9) | `npx expo export --platform web --output-dir <scratchpad>` (citypass) | 0 | export succeeded. Output went outside the repo |
| 4 | Review verdict, and later fixes re-reviewed | file mtimes | - | PASS. review-report.md (22:48) is PASS and is newer than every source change: the D2/D3 files from 22:23-22:24, the cycle-2 data files from 22:37, and the cycle-3 `text-recognition.ts`/test from 22:42. Review defect 1 (cycle 3 change not in any report) is resolved: fix-report.md now has a Cycle 3 section (22:49). The only file changed after the review is fix-report.md itself (docs only) |
| 5 | ui-test-report open critical/major | - | - | none |
| 6 | fix-report: every defect FIXED with a regression test | - | - | D1, D2, D4 and cycle 3 are FIXED, each with tests or a sweep. D3 is FIXED for the review step. The capture step keeps the plan text, which is correct |
| 7 | Acceptance criteria | - | - | all MET (table below) |
| 8 | Diff hygiene | grep over every file changed since the last release review, plus `citypass/src` and backend `src`/`test` | 1 (no match) | no `console.log`/`debugger`, no `.only`/`.skip`/`xit`/`fit`, no TODO/FIXME, no commented-out code, no secrets. Changed files are exactly those listed in fix-report cycles 2-3, plus generated files (`citypass/expo-env.d.ts`, the git-ignored `qr-public-key.dev.pem` with its hash unchanged, emulator `*-debug.log`) |
| 9 | Feature doc | - | - | the plan requires README callable docs only. They are present |
| 10 | Real personal data (BUVPA.xlsx) | my own extraction of all 1648 cell values, matched against every text file (588 files) in citypass, citypass-backend, citypass-portal and docs/. Excluded: node_modules, lib, .emulator-data, .git, android, ios, *.xlsx | - | PASS. 0 phone matches (any separator, with a `0`/`63`/`+63` prefix or none, digit runs normalized to 10 digits). 0 birth-date matches (ISO, slash forms and Excel serials). Full-cell-value matches are only column headers, generic values (city, business categories, civil-status words) and the public association/organization names. No two non-generic tokens from the same sheet row appear together on any repo line, so no real names or addresses are present. The single-token matches are common words, pre-existing mockup names or image URL fragments. I deleted the scratch extraction and scripts afterwards. No real values are written in this report |

## Cycle 3 change review (`citypass/src/services/text-recognition.ts` and its test)

- Correct. The change replaces the package JS import, whose entry calls `requireNativeModule` and throws at load time in a build without the module. It now uses `requireOptionalNativeModule<TextExtractorModule>('ExpoTextExtractor')`, exported by `expo` (~58.0.26). The result is cached on first use, and a try/catch adds a further guard.
- It does the same work as the `expo-text-extractor` 2.0.0 wrapper (`node_modules/expo-text-extractor/src/index.ts`). It reads `isSupported` from the native module and calls `extractTextFromImage(uri.replace('file://', ''))`.
- The photo is still deleted in `finally` on every path: success, OCR failure, unsupported, and module missing. `text-recognition.web.ts` is unchanged.
- The package stays in `package.json` (`^2.0.0`), so autolinking still includes the native module in new builds.
- Test: `src/services/__tests__/text-recognition.test.ts` mocks `expo` and makes the package entry throw and flag itself if loaded. It covers success with the `file://`-stripped path, OCR failure, an unsupported device, a missing native module (no throw, reports unsupported, rejects, deletes the photo, package JS never loaded), safe `deletePhoto`, and web. It passes.
- In scope: AC1b and AC1c.

## Acceptance criteria

| ID | Status | Evidence (this cycle) |
|---|---|---|
| AC1 (typed fallback) | MET | ScannerScreen suite passes |
| AC1a | MET | CardCapture.test.tsx passes |
| AC1b | MET | text-recognition, card-ocr and CardCapture tests pass. Photo deleted in `finally` |
| AC1c | MET | fallback tests pass. A missing native module gives unsupported without throwing |
| AC2 | MET | backend unit tests (printed-id, printed-card) pass |
| AC3 / AC3a | MET | unit, emulator and ScanResult/CardCapture tests pass |
| AC4 | MET | VendorProfile tests pass |
| AC5 | MET | ScannerScreen/ScanResult tests pass |
| AC6 / AC6a | MET | emulator suite 306/306 |
| AC7 | MET | emulator suite passes |
| AC8 | MET | manual-entry tests pass |
| AC9 | MET | every command above exits 0, including the web export |
| AC10 | MET | check 10 above. The previous blocker (association-import feature-plan.md:12) is now synthetic |
| AC11 | MET | card-ocr.test.ts and printed-card.test.ts pass with synthetic data |

## Blocking items

None.

## Unresolved issues (non-blocking), by severity

1. [minor, product decision, carried] A renewed vendor with the old card gets "Unregistered ID Card", not the stale "mismatch" result. This follows the plan's decision order.
2. [minor, by design, carried] If OCR misses the association or business line, a nearby fixed card line can be read in its place. That gives a false `id-mismatch`, which the inspector can see in the review panel and fix by retaking the photo.
3. [minor, carried] `VendorProfileScreen` renders for any history scan that has a vendor, with no badge unless the status is `id-mismatch`.
4. [note] OCR of a real printed card on a device is still not verified. A rebuilt Android dev build with the module now exists (fix-report cycle 3). Mobile testing is deferred by the user.
5. [note, outside this feature] `citypass-portal/.env` is not git-ignored (`git check-ignore` exit 1). It holds only public `EXPO_PUBLIC_*` Firebase client config. Ignore it before the first commit. `citypass/.env` is ignored.
6. [note] Portal jest prints "worker failed to exit gracefully" (an open handle in some test). Not a failure.
7. [note, outside the repo] The shared session scratchpad still holds earlier agents' files whose names suggest data sweeps (e.g. `pii2.out`, `tokens.txt`, `targets.txt`, `x/`). I did not create or inspect them. Consider deleting them if they hold extracted sheet values.
