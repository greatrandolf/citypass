# Feature plan: scanner app login, QR scanner and scan result

- **Date:** 2026-11-26
- **Request:** "Let's proceed with the citypass folder for mobile apps. Create login, scanner and scanner result screen based on the html files for your reference. Follow docs/project-structure."
- **References:** `citypass/ui-ux/vendor-management/scanner.html`, `scanner-result.html` (390 px mobile mocks); `docs/project-structure.md` (repo root). No login mock exists, so the login screen follows the same design language (and the portal's login behaviour).
- **App:** `citypass/` (Expo SDK 58, expo-router, currently the starter template). Backend: `citypass-backend/` (Firebase project `citypass-29c3b`, region `asia-southeast1`). All app paths below are relative to `citypass/`.
- **Who uses it:** field staff with the `inspector` or `officer` custom claim and an active `officers/{uid}` doc (same rule as `verifyPass`).
- **Testing scope:** web first in the browser (manual ID entry, all states, widths 320/375/390/430, light/dark). A real camera scan needs a device or a browser with a camera; that is noted as unverified if it can't be run.

## Decisions (deviations from the mocks, on purpose)
1. The mock's **"Test Scan States" buttons** (Valid / Expired / Not Found links) and the **result page's state tabs** are prototype-only. They are removed: the result always comes from a real check. Testing the states uses manual ID entry against emulator data (valid, expired and unknown IDs).
2. The mock's third bottom tab **"Portal"** becomes **"Account"** (signed-in name, email, role, Sign out). The app needs a sign-out and the portal is a separate web app.
3. **"Registry Sync: <date>"** becomes **"Online check · <today, Manila>"**: every check goes to the server, nothing is cached offline.
4. **"Assigned Sector"** becomes two rows, **Association** and **Business type**: that is what the registry stores.
5. **"QR Checksum: MATCHED"** shows **MATCHED** for a valid/expired QR, **MISMATCH** for a superseded QR, and **"Manual ID entry"** (row label "Checked by") when the ID was typed.

## Backend changes (`citypass-backend/functions`)
- **`verifyPass`**: the response also returns `scanId` (the `scans/{id}` audit doc it writes), and the doc gets `method: "qr"`. Nothing else changes; the summary stays scanner-safe.
- **New `lookupPass({ vendorId })`**: staff `officer`|`inspector`. It validates the ID format (`invalid-argument` otherwise) and decides from the vendor doc: missing → `not-registered`, `status: revoked` → `revoked`, expiry before today (Manila; the expiry day is still valid) → `expired`, else `valid`. It writes a `scans` doc with `method: "manual"`, `tokenId: vendorId`, and returns `VerifyPassDto` + `scanId` + `method`. Tampered and mismatch statuses can't come from a manual lookup.
- **New `recordScanAction({ scanId, action })`**: staff `officer`|`inspector`. `action` is one of:
  - `inspected`: only when the scan status is `valid`.
  - `renewal-flagged`: only when the scan status is `expired`.
  - `reported`: only when the status is `not-registered`, `tampered`, `mismatch` or `revoked`.

  Only the user who made the scan may record its action (otherwise `permission-denied`). The scan doc must exist (otherwise `not-found`). It sets `action`, `actionBy` and `actionAt`, at most once: a second call gets `failed-precondition` "Already recorded". It returns `{ scanId, action, actionAt }`.
- **`storage.rules`**: vendor photos are readable by `inspector` as well as `officer` (writes stay officer-only), so the result can show the photo for a face check.
- **Tests:** unit tests for the lookup decision and the action/status rules; emulator tests for `lookupPass`, `recordScanAction` (owner only, once only, status fit) and `verifyPass` `scanId`; a rules test for inspector photo reads. Run `npm run build`, unit and emulator tests (the emulator script already isolates `TMPDIR`; never delete or overwrite `citypass-backend/.emulator-data`).
- **No deploy.** Live deployment needs the user's explicit approval.

## App structure (per `docs/project-structure.md`)
Create the parts the doc lists as "not created yet", following the portal (`citypass-portal/`) as the reference implementation. Copy and trim; don't import across apps.
- **Config files:**
  - `tsconfig.base.json` with the `@/*`, `@/assets/*`, `@packages/ui/*` and `@packages/responsive` paths
  - the Jest config in `package.json` (jest-expo, reanimated resolver), `jest.setup.tsx` and `jest/` fakes
  - `eslint.config.js`
  - `.env.example`. Also create a local `.env` with the same public Firebase web config as `citypass-portal/.env` plus `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1`; it is git-ignored, so add `.env` to `.gitignore`.
- **Dependencies:** install with `npx expo install`: `firebase`, `@react-native-async-storage/async-storage`, `expo-camera`, `react-native-svg` (only if the copied Icon/BrandMark needs it), and the three `@expo-google-fonts/*` fonts the portal uses. Dev dependencies match the portal's jest/eslint/testing-library versions.
- **`app.json`:** add the `expo-camera` plugin with `cameraPermission` "Allow CityPass Verifier to use the camera to scan vendor ID QR codes." and `barcodeScannerEnabled: true`, with `recordAudioAndroid: false` and no microphone use. Set `name` to "CityPass Verifier". Keep `web.output: "server"` (so code must be SSR-safe: no Firebase or camera calls at import time).
- **`packages/ui/src/`:** copy from the portal only what the screens use, e.g. Button, IconButton, TextField, Icon (+ icons map with the new symbols below), Badge, Banner, Card, BrandMark. Each copied component keeps its tests.
- **`src/constants/theme.ts`:** the portal's theme (the same tokens as the mocks: primary `#00274A`, secondary container `#FEB64F`, success/warning/error containers, fonts Wix Madefor Display / Radio Canada Big / Red Hat Mono, light + dark).
- **`src/services/firebase/`:** app, auth (native AsyncStorage persistence / web browserLocal), config (emulator switch), callables (typed: `verifyPass`, `lookupPass`, `recordScanAction`), errors (map to user messages), storage (photo download URL).
- **`src/services/`:** an `auth` contract plus a Firebase implementation, and a `scans` service with `verifyQr(token)`, `lookupId(id)`, `recordAction(scanId, action)` and `photoUrl(path)`. Jest swaps in fakes, as in the portal.
- **`src/hooks/`:**
  - `use-auth` (session, restore, sign in/out; the allowed role comes from the ID token claims, `officer` or `inspector`)
  - `use-scan-history`: in memory, newest first, the last 50 results; cleared on sign-out.
- **Routes `src/app/`** (route files only import from `src/screens`):
  - `_layout.tsx`: fonts, theme, providers, and the auth gate. Signed out → `(auth)/login`; signed in → `(scanner)`.
  - `(auth)/_layout.tsx` and `(auth)/login.tsx`.
  - `(scanner)/_layout.tsx`: a stack holding the tabs plus the result screen.
  - `(scanner)/(tabs)/_layout.tsx`: bottom tabs Scanner / Results / Account. Use the expo-router tabs API documented for SDK 58; check the docs first.
  - `(scanner)/(tabs)/index.tsx` (Scanner), `results.tsx` and `account.tsx`.
  - `(scanner)/result/[scanId].tsx`.
- **Screens:**
  - `src/screens/shared/Login/`
  - `src/screens/scanner/Scanner/`, `ScanResult/`, `ScanHistory/` and `Account/`
  - each folder has `index.ts`, `styles.ts`, `<Name>Screen.tsx` and sub-components; styles live in `styles.ts`.
- **Clean up:** remove the starter template routes and components (`explore.tsx`, `app-tabs*`, `animated-icon*`, `hint-row`, `web-badge`, `external-link`, `ui/collapsible`) and the unused images.
- **Docs:** update the "Current state vs. target" section of `docs/project-structure.md` for `citypass/`.

## Screens

### Login (`screens/shared/Login`)
- **Layout:** full-height primary-blue top area with the city seal (BrandMark), "CityPass Verifier" and the gold subtitle "Cebu City Field Inspector", then a surface card with:
  - the title "Sign in"
  - the body text "Use your Cebu City inspector account."
  - Email and Password fields (show/hide toggle, `textContentType`/`autoComplete` set)
  - a primary "Sign in" button with a loading state
- **Errors:** an inline error banner using the portal's messages, except not-authorized: "This account is not authorized for the CityPass scanner." Keyboard-safe (scroll / KeyboardAvoidingView); Enter submits on web.
- **Session:** the session persists across reloads and launches. The screen never logs or stores the password.

### Scanner (tab "Scanner")
- **Header** (primary): seal, "CityPass Verifier", gold subtitle "Cebu City Field Inspector" (or "Cebu City Officer" for an officer-only account). The torch IconButton (`flashlight_on`/`flashlight_off`, label "Turn flashlight on/off") shows only while the camera is running.
- **Viewfinder:**
  - a 3:4 rounded frame over a `CameraView` (`barcodeScannerSettings: { barcodeTypes: ['qr'] }`, `enableTorch`), with a 35% primary tint
  - top pill: "Align QR code inside frame"
  - centre: the gold reticle (192 px, `qr_code_scanner` icon)
  - bottom mono pill: "Online check · Nov 26, 2026"
  - the camera is mounted only while the screen is focused (one camera at a time)
- **Camera states, all inside the frame:**
  - loading permission
  - not yet asked: "Allow camera" button
  - denied: explanation; "Open settings" on native, browser instructions on web
  - no camera (web `isAvailableAsync() === false`): "No camera found. Enter the Vendor ID below."
    - _Superseded by `remove-manual-entry`: the copy is now "No camera found. Use a phone or computer with a camera to scan the ID's QR code." and the denied messages no longer mention entering the Vendor ID._
  - mount error
- **On scan:**
  - Ignore further codes while a check runs and repeat codes of the same value for 3 s.
  - Show a "Checking…" overlay with a spinner, call `verifyQr`, add the result to history, then push `/result/<scanId>`.
  - On a network or server error, show a banner above the manual card ("Could not reach the registry. Check your connection and try again.") and resume scanning.
  - On `unauthenticated` or `permission-denied`, sign out with the not-authorized message.
- **"Verify Printed ID" card:**
  - _Superseded by `remove-manual-entry`: the standalone manual Vendor ID entry card was removed; the Scanner is QR-first._
  - title, and the body text "Scan the QR code or enter the Vendor ID printed on the card."
  - mono input (placeholder `CEB-VND-2026-0418`, auto-capitalise, trimmed) and a primary "Check" button
  - client-side check `^CEB-VND-\d{4}-\d{4}$` with a sequence of 0001 or higher (matching the backend) with the inline error "Enter an ID like CEB-VND-2026-0418."
  - loading state while checking; then the same flow as a scan (`lookupId`)

### Scan result (`/result/[scanId]`)
- **Header:** a back button ("Back to Scanner"), "Verification Result" with the gold subtitle "Cebu CityPass Registry", and the seal on the right.
- **Status banner** (icon, title, text), one per status:
  - **valid** (success colours, `verified`): "Valid & Registered ID", "Printed ID matches official Cebu City QR record." For a manual lookup the text is "Vendor ID matches an active Cebu City record."
  - **expired** (warning, `schedule`): "Accreditation Expired", "ID matches registry, but validity lapsed N day(s) ago." N is the days since the expiry date in Manila.
  - **not-registered** (error, `gpp_bad`): "Unregistered / Not Found", "No Cebu City Hall record matches this QR code." For a manual lookup: "…matches this Vendor ID."
  - **tampered** (error, `gpp_bad`): "Invalid or Tampered QR", "This QR code was not issued by Cebu CityPass or has been altered."
  - **mismatch** (error, `sync_problem`): "QR Does Not Match Record", "This vendor is registered, but the QR is outdated or altered. A newer ID may have been issued."
  - **revoked** (error, `block`): "Pass Revoked", "This vendor's pass has been revoked by the City Market office."
- **Vendor card (when the result has a vendor):**
  - an 80 px photo, bordered in the status colour, with an initials fallback while loading or on failure
  - the mono vendor ID, the name, and a status pill (Active Pass / Expired / Revoked / Mismatch)
  - rows: Association, Business type, Valid Until or Expired On (in the status colour, `MMM D, YYYY`), and QR Checksum or "Checked by"
- **No vendor (not-registered/tampered):** the "Unverified QR Payload" card (titled "Unverified Vendor ID" for a manual lookup) (`no_accounts`) with "ID: <id>", or "ID: unreadable" for tampered. Its note: "This printed ID may be counterfeit, altered, or not yet registered in the Cebu City Market records."
- **Actions:**
  - the primary button depends on the status: valid "Log Verified Inspection" (`task_alt`, primary), expired "Flag for Renewal" (`notification_important`, warning), the red statuses "Report Unregistered ID" / "Report Invalid ID" (`report`, error)
  - pressing it calls `recordAction`, with a loading state; on success the button becomes disabled and shows "Inspection logged" / "Flagged for renewal" / "Reported" with a check icon and the time. Errors show inline.
  - the outlined "Scan Next ID" (`qr_code_scanner`) returns to the Scanner tab
- **Edge cases:** "Checked at <time>" in small text. If the `scanId` isn't in history (for example after a web reload): "This result is no longer available." plus Scan Next ID.

### Results (tab)
- A list of this session's checks, newest first. Each row shows the status icon on its colour container, the name (or the ID, or "Unreadable QR"), the status label, the vendor ID and the time. Tap opens the result.
- Empty state: `fact_check` icon, "No scans yet", "Scanned and checked IDs appear here until you sign out."

### Account (tab)
- The name (from the Auth displayName or email), email and role badge(s).
- "Sign out" (outlined, error colour), which clears the history and returns to Login.

## Accessibility and quality
- Touch targets ≥ 44 px; every icon-only button has an accessible label.
- The status banner uses `accessibilityRole="alert"` and its colour is never the only signal (title text plus icon).
- Inputs have labels; there is a visible focus ring on web.
- Light and dark mode both use tokens. The mocks are light; dark uses the theme's dark tokens, and the header stays primary.
- Safe areas are respected (top header, bottom tabs).
- No horizontal overflow at 320–430 px. On wide web, content is centred with a max width of 480.
- No personal data in logs; tests use synthetic vendors only (never BUVPA.xlsx data).

## Acceptance criteria
- **AC1 Login.** A valid inspector or officer signs in and lands on Scanner. Wrong credentials show "Incorrect email or password." An account with neither claim (or an inactive officer doc, detected by the first callable's `permission-denied`) is signed out with the not-authorized message. The session survives a reload.
- **AC2 Auth gate.** Signed-out users can't reach the scanner routes (redirect to login). Signed-in users opening `/login` go to Scanner.
- **AC3 Scanner layout.** It matches `scanner.html` with the decisions above:
  - the header with the seal, title, subtitle and torch
  - the 3:4 viewfinder with the pills and gold reticle
  - the Verify Printed ID card with manual entry
    - _Superseded by `remove-manual-entry`: the manual entry card is no longer shown._
  - the bottom tabs Scanner / Results / Account
- **AC4 Camera states.** Every permission and availability state shows its message inside the frame. The camera is unmounted when the tab isn't focused. The torch toggles `enableTorch`.
- **AC5 Scan flow.**
  - A scanned QR calls `verifyPass` once, even when the same code is seen repeatedly; duplicate frames within 3 s are ignored and nothing new is accepted while a check is in flight.
  - The flow shows "Checking…", then opens the result.
  - A network error shows the banner and resumes scanning.
  - This is unit-tested with a mocked `CameraView`/`onBarcodeScanned`.
- **AC6 Manual entry.** A malformed ID shows the inline error and makes no call. A valid-format ID calls `lookupPass` and opens the result. The valid, expired and not-registered states are reachable from emulator data.
  - _Superseded by `remove-manual-entry`: manual entry was removed from the app (the backend `lookupPass` is unchanged); this AC no longer applies._
- **AC7 Result screen.** It matches `scanner-result.html` for valid, expired and not-registered. Tampered, mismatch and revoked have their own texts as above. The vendor card shows only scanner-safe fields, and the photo loads (inspector can read it) or falls back to initials. The expired days count is correct.
- **AC8 Actions.** Each status shows its action. Recording succeeds once and the button shows the done state; repeating is blocked. Scan Next ID returns to Scanner.
- **AC9 Results and Account.** History lists this session's checks newest first and opens them. The empty state works. Sign out clears history and returns to Login.
- **AC10 Backend.**
  - `verifyPass` returns a `scanId`.
  - `lookupPass` and `recordScanAction` follow the rules above, with every error code covered by tests.
  - Inspectors can read vendor photos but not write them.
  - Build, unit and emulator tests pass.
  - The user's running emulators and `.emulator-data` are unharmed.
- **AC11 Quality.**
  - No horizontal overflow at 320/375/430 px; light and dark both readable; labels on icon buttons.
  - The app is structured per `docs/project-structure.md`, and the template leftovers are removed.
  - `npx tsc --noEmit`, `npx expo lint` and `npx jest` pass in `citypass/`.
  - The web export (`npx expo export -p web`) builds (SSR-safe).
  - `npx expo-doctor` reports no dependency problems that the change introduced.

## Amendment A (2026-11-26): QA fixes
- Manual entry also rejects sequence 0000, so the error stays inline (the backend rejects it).
- The no-vendor card title is "Unverified Vendor ID" for a manual lookup.
- Initials for "SURNAME, GIVEN" names use the given name, then the surname (e.g. "MA").
