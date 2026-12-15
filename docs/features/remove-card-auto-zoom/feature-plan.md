# Feature plan: remove-card-auto-zoom (2026-12-13)

## Request
"Please remove the zoom-in scanning"

## What it removes
`verifier-card-auto-zoom` (2026-12-11, plan in `citypass-portal/docs/features/verifier-card-auto-zoom/`). After a CityPass QR is read, the Verifier zooms the camera in, steered by the QR's position, until the card fills the gold guide. Only then does it take the card photos. The first photo waits up to 1.5 s for this.

## Change (Verifier app `citypass/`)
1. `Viewfinder.tsx`: remove `fitCard` from `ViewfinderHandle`, the zoom state, the controller, the layout measurements used only for zoom, and `FIT_QR_LOST_MS`. Remove the `zoom` prop from `CameraView`, so the camera stays at its default zoom (0). `onBarcodeScanned` keeps only the scan hand-off.
2. `ScannerScreen.tsx`: remove `CARD_FIT_MS` and the `fitCard` call. The first card photo is taken at once; retries keep their existing `AUTO_READ_RETRY_MS` (0.8 s) pause.
3. Delete `src/utils/card-zoom.ts` and its test. Nothing else imports it.
4. Tests: remove the "card auto-zoom" block in `ScannerScreen.test.tsx`, and add a regression test that the camera is never given a zoom during the card step.

Unchanged: QR-first flow, guide text, card guide, OCR, merging of reads, retries (3 attempts), report photos, typed entry, camera messages.

## Acceptance criteria
- **AC1** After a CityPass QR is read, the camera does not zoom: `CameraView` gets no `zoom` other than 0 or undefined, before, during and after the card step.
- **AC2** The first card photo is taken without waiting for a fit. Later attempts still pause `AUTO_READ_RETRY_MS` before their photo.
- **AC3** No zoom code is left: no `card-zoom` module, `fitCard`, `CARD_FIT_MS` or `FIT_QR_LOST_MS` in `src/`.
- **AC4** The rest of the card step behaves as before: existing ScannerScreen and Viewfinder tests pass unchanged, apart from the removed zoom block.
- **AC5** Gates: Verifier jest (full suite), `tsc --noEmit`, `expo lint` pass.
- **AC6** On a real phone: after scanning, the preview stays wide and the card is read. This is pending the user's device test, because the simulator has no camera.

## Risks
- Cards held far away give smaller text to read, as before 2026-12-11. The guide text still tells the inspector to fit the whole card in the frame.
- An installed APK keeps zooming until a new build is installed.
