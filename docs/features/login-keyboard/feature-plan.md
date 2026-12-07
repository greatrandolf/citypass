# Verifier login: keep the form visible above the keyboard

## Request (user, 2026-12-01)
"Update the login of the CityPass mobile Verifier so that when entering the password while the keyboard is shown, it scrolls up, and hide the logo with animation, or make it small, so that the user can see the login form."

## Context
- Screen: `src/screens/shared/Login/LoginScreen.tsx` (navy brand area with a 72 px seal, title and subtitle, then the sign-in card: email form or PIN pad).
- Today: `KeyboardAvoidingView` uses `padding` on iOS and nothing on Android. Expo SDK 58 Android apps are edge-to-edge, so the window does not resize for the keyboard and the keyboard covers the password field and the Sign in button.
- Reanimated 4 is already a dependency. Its `useAnimatedKeyboard` is deprecated, and `react-native-keyboard-controller` would add a native module and need a new dev build, so this uses React Native's `Keyboard` events plus Reanimated `withTiming`.

## Plan
1. `src/hooks/use-keyboard-height.ts`: current keyboard height from `Keyboard` events (`keyboardWillShow/WillHide` on iOS, `keyboardDidShow/DidHide` on Android); 0 when hidden.
2. `LoginScreen`:
   - Android: add the keyboard height as bottom padding to the scroll content so everything can scroll above the keyboard (iOS keeps `KeyboardAvoidingView` `padding`).
   - When the keyboard opens, scroll the sign-in card to the top of the visible area (`scrollTo` the card's measured y minus a small margin), animated.
   - Compact brand area while the keyboard is open, animated with Reanimated `withTiming` (about 220 ms; Reanimated's default `ReduceMotion.System` makes it instant when the OS reduces motion): seal 72 → 36 px, top padding reduced, subtitle fades out and collapses. It restores when the keyboard closes. The title "CityPass Verifier" stays.
   - Applies to the email form and the PIN pad alike.

## Acceptance criteria
- **LK-1** With the keyboard open on the email form (Android and iOS), the focused field, the password field and the Sign in button are visible above the keyboard, and the screen can scroll to every control.
- **LK-2** Opening the keyboard animates the brand area to compact (seal 36 px, subtitle hidden); closing the keyboard animates it back to the full layout (seal 72 px, subtitle visible).
- **LK-3** While compact, the hidden subtitle is hidden from screen readers; the seal keeps its accessible name "Cebu City seal".
- **LK-4** No layout jump or crash when the keyboard opens and closes repeatedly, or when switching between the PIN pad and the email form.
- **LK-5** Unit tests: `useKeyboardHeight` follows show/hide events; `LoginScreen` switches to compact on keyboard show and back on hide. `npx jest`, `npx tsc --noEmit` and `npx expo lint` pass.
- **LK-6** Scope: only the Verifier login (`citypass/`); no new native dependencies; the portal is unchanged.

## Verification limits
Keyboard behavior needs a device or emulator. Unit tests cover the logic; a check on an Android device or emulator is left for the user unless they ask for an emulator run.
