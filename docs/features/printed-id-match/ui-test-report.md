# UI / QA report: printed-id-match

- **Date:** 2026-11-26
- **Environment:** dev Firebase emulators (Auth 9099, Firestore 8080, Functions 5001), synthetic QA inspector account, synthetic vendors CEB-VND-2026-0135 (valid) and CEB-VND-2026-0136 (expired).

## Backend end-to-end (callable `verifyPass` over HTTP, as the inspector)

| Case | Expected | Result |
|---|---|---|
| Valid QR (0135), printed `ceb-vnd-2026-0135` | `valid`, printedId normalized | `valid`, printedId `CEB-VND-2026-0135` ✔ |
| Valid QR (0135), printed 0136 (registered) | `id-mismatch`, owner 0135, ownerStatus valid | as expected ✔ |
| Valid QR (0135), printed 0999 (unregistered) | `id-mismatch`, owner 0135 | as expected ✔ |
| Valid QR, no printedId | unchanged `valid` | ✔ |
| printedId `CEB-VND-2026-0000` | `invalid-argument`, no scan doc | `INVALID_ARGUMENT`, no scanId ✔ |
| Non-CityPass text `https://example.com/hello` | `tampered` | ✔ |
| CityPass-shaped token, altered signature | `tampered` | ✔ |
| Expired vendor QR (0136), matching printed ID | `expired` | ✔ |

Vendor summary keys in every response: `associationName, businessType, expiryDate, fullName, id, photoPath` (no birth date, address or contact).

## App UI

- The camera flow (scan → printed-ID step → result → owner profile) cannot be driven in the browser pane (camera blocked) and was not run on a device: per the current instruction, mobile testing is deferred. It is covered by component tests: ScannerScreen (printed-ID step: empty field, validation incl. 0000, Return submits, Cancel resumes, non-CityPass text skips the step), ScanResult (Failed / Unverified QR Code, Unregistered ID Card, owner row navigation, Report), VendorProfile (fields, badge, missing-scan empty state, no personal fields).
- Checks this cycle: app `tsc --noEmit` OK, `expo lint` OK, jest 24 suites / 246 tests pass; backend lint OK, unit 158 pass (emulator suite 264 pass in the developer's run).

## Open items

- Real camera scan of a printed card on a device: not verified.

No defects found.

## Amendment A (card capture / OCR): QA, 2026-11-26

Backend end-to-end on the dev emulators (inspector account; printed fields built from the stored synthetic vendor records, so no names are reproduced here):

| Case | Expected | Result |
|---|---|---|
| All five card fields equal to the QR owner | `valid`, all `match` | ✔ |
| One-letter OCR typo in name + `2O26` in the ID | `valid`, all `match` (tolerance) | ✔ |
| Same vendor ID, another vendor's name/association/business/expiry | `id-mismatch`, vendorId match, other four mismatch | ✔ |
| Only the expiry differs | `id-mismatch`, expiryDate mismatch | ✔ |
| Another vendor's card entirely | `id-mismatch`, all mismatch | ✔ |
| Only vendor ID + name read | `valid`, other three `unread` | ✔ |
| Association of 201 chars | `invalid-argument` | ✔ |
| Legacy `printedId` only | `valid`, no fieldChecks | ✔ |

App: capture → OCR → review → result is covered by component tests with an OCR fake (CardCapture, ScannerScreen, ScanResult, text-recognition service incl. photo deletion). Not run on a device yet: needs a rebuilt development build (new native module `expo-text-extractor`) and a printed card.

Checks this cycle: app tsc OK, lint OK, jest 27 suites / 295 tests; backend lint OK, unit 196 (emulator suite 306 in the developer's run).

Known limitation (by design): if OCR misses the association or business line, a nearby fixed card line can be read in its place; the server then reports a mismatch that the inspector sees in the review panel and can retake.
