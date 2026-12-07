import { cameraState } from '../Viewfinder';

const p = (granted: boolean, status: 'granted' | 'denied' | 'undetermined', canAskAgain = true) => ({ granted, status, canAskAgain });

describe('cameraState (AC4)', () => {
  it.each([
    [null, p(true, 'granted'), false, 'loading'],
    [true, null, false, 'loading'],
    [false, p(true, 'granted'), false, 'unavailable'],
    [false, null, false, 'unavailable'],
    [true, p(false, 'undetermined'), false, 'ask'],
    [true, p(false, 'denied', false), false, 'denied'],
    [true, p(false, 'denied', true), false, 'denied'],
    [true, p(true, 'granted'), true, 'error'],
    [true, p(true, 'granted'), false, 'ready'],
  ] as const)('available=%p permission=%j mountError=%p → %s', (available, permission, mountError, expected) => {
    expect(cameraState(available, permission, mountError)).toBe(expected);
  });
});
