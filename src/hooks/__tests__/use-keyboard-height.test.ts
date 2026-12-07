import { act, renderHook } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform } from 'react-native';

import { useKeyboardHeight } from '../use-keyboard-height';

/** LK-5: the hook follows the platform's keyboard show / hide events. */
describe('useKeyboardHeight', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it.each([
    ['android', 'keyboardDidShow', 'keyboardDidHide'],
    ['ios', 'keyboardWillShow', 'keyboardWillHide'],
  ] as const)('%s: %s / %s', async (os, showEvent, hideEvent) => {
    Platform.OS = os;
    const { result } = await renderHook(() => useKeyboardHeight());
    expect(result.current).toBe(0);
    await act(async () => {
      DeviceEventEmitter.emit(showEvent, { endCoordinates: { height: 320, screenX: 0, screenY: 0, width: 400 } });
    });
    expect(result.current).toBe(320);
    await act(async () => {
      DeviceEventEmitter.emit(hideEvent, { endCoordinates: { height: 0, screenX: 0, screenY: 0, width: 400 } });
    });
    expect(result.current).toBe(0);
  });
});
