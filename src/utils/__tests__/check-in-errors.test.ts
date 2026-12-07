/** sweeper-mobile-check-in AC-24, AC-26: failure outcomes and messages (the plan's table). */
import { CheckInError, type CheckInErrorReason } from '@/services/sweepers';
import { checkInMessage, checkInMessages, classifyCheckInError, NOT_SENT_MESSAGE } from '@/utils/check-in-errors';

const TABLE: [CheckInErrorReason, 'retry' | 'fixable' | 'final', string][] = [
  ['outside-route', 'fixable', 'You are outside Route 7. Move inside the route area, then update your location and retry.'],
  ['low-accuracy', 'fixable', 'Your location is not accurate enough (needs 50 m or better). Wait for a better GPS signal and retry.'],
  [
    'no-active-shift',
    'final',
    'Route 7 has no shift in progress right now. Check-ins open 15 minutes before a shift starts and close when it ends.',
  ],
  ['photo-invalid', 'final', 'The photo could not be used. Retake it.'],
  ['route-not-found', 'final', 'This route no longer exists. Refresh the route list.'],
  ['not-owner', 'final', 'This check-in was already sent from another account.'],
  ['not-authorized', 'final', 'Your account cannot send check-ins. Sign in again or ask your administrator.'],
  ['invalid-request', 'final', 'The app sent an invalid check-in. Update the app or contact support.'],
  ['network', 'retry', 'Not sent yet. Your check-in is saved on this phone and will be sent when you are back online.'],
];

describe('classifyCheckInError (AC-24)', () => {
  it.each(TABLE)('%s → %s with the plan message', (reason, outcome, message) => {
    expect(classifyCheckInError(new CheckInError(reason))).toEqual({ outcome, reason });
    expect(checkInMessage(reason, 7)).toBe(message);
    expect(checkInMessages(7)[reason]).toBe(message);
  });

  it('anything that is not a CheckInError is a network failure (retry)', () => {
    expect(classifyCheckInError(new Error('socket hang up'))).toEqual({ outcome: 'retry', reason: 'network' });
    expect(classifyCheckInError(undefined)).toEqual({ outcome: 'retry', reason: 'network' });
    expect(NOT_SENT_MESSAGE).toBe(TABLE[8][2]);
  });
});
