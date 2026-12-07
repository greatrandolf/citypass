/**
 * What the app does with each `submitRouteCheckIn` failure (plan M8 and the "Error → message map").
 * Pure: the outcome decides whether the outbox item is kept and which actions the screen offers.
 */
import { CheckInError, type CheckInErrorReason } from '@/services/sweepers';

/**
 * - `retry`: kept as "Not sent yet" and resent automatically with the same `clientRequestId`.
 * - `fixable`: kept; the screen offers "Update location and retry".
 * - `final`: the item is deleted at once (it can never be accepted); the reason is shown.
 */
export type CheckInFailureOutcome = 'retry' | 'fixable' | 'final';

export type ClassifiedCheckInError = { outcome: CheckInFailureOutcome; reason: CheckInErrorReason };

const OUTCOMES: Record<CheckInErrorReason, CheckInFailureOutcome> = {
  'outside-route': 'fixable',
  'low-accuracy': 'fixable',
  'no-active-shift': 'final',
  'photo-invalid': 'final',
  'route-not-found': 'final',
  'not-owner': 'final',
  'not-authorized': 'final',
  'invalid-request': 'final',
  network: 'retry',
};

/** Any error from `submitCheckIn`. Anything that is not a `CheckInError` is treated as a network failure (retry). */
export function classifyCheckInError(error: unknown): ClassifiedCheckInError {
  const reason: CheckInErrorReason = error instanceof CheckInError ? error.reason : 'network';
  return { outcome: OUTCOMES[reason], reason };
}

export const NOT_SENT_MESSAGE =
  'Not sent yet. Your check-in is saved on this phone and will be sent when you are back online.';

/** A check-in sent after its shift ended is refused even if the photo was taken in time (plan Q1). */
export const LATE_DELIVERY_NOTE =
  'A check-in that reaches the server after the shift has ended is not accepted, even if the photo was taken during the shift.';

/** The message for a failure; `routeNumber` fills "Route N". */
export function checkInMessage(reason: CheckInErrorReason, routeNumber: number): string {
  switch (reason) {
    case 'outside-route':
      return `You are outside Route ${routeNumber}. Move inside the route area, then update your location and retry.`;
    case 'low-accuracy':
      return 'Your location is not accurate enough (needs 50 m or better). Wait for a better GPS signal and retry.';
    case 'no-active-shift':
      return `Route ${routeNumber} has no shift in progress right now. Check-ins open 15 minutes before a shift starts and close when it ends.`;
    case 'photo-invalid':
      return 'The photo could not be used. Retake it.';
    case 'route-not-found':
      return 'This route no longer exists. Refresh the route list.';
    case 'not-owner':
      return 'This check-in was already sent from another account.';
    case 'not-authorized':
      return 'Your account cannot send check-ins. Sign in again or ask your administrator.';
    case 'invalid-request':
      return 'The app sent an invalid check-in. Update the app or contact support.';
    case 'network':
      return NOT_SENT_MESSAGE;
  }
}

/** The plan's message table, keyed by reason, for a route number (used by tests and the result card). */
export function checkInMessages(routeNumber: number): Record<CheckInErrorReason, string> {
  const reasons = Object.keys(OUTCOMES) as CheckInErrorReason[];
  return Object.fromEntries(reasons.map((r) => [r, checkInMessage(r, routeNumber)])) as Record<CheckInErrorReason, string>;
}

/** `CHECK_IN_MESSAGES` for messages that do not name a route. */
export const CHECK_IN_MESSAGES = {
  notSent: NOT_SENT_MESSAGE,
  lateDelivery: LATE_DELIVERY_NOTE,
  photoPrepare: 'The photo could not be prepared. Retake it.',
} as const;
