import { useWindowDimensions } from 'react-native';

import { getBreakpoints, type BreakpointState } from './breakpoints';

/** Current breakpoint flags; re-renders when the window is resized or rotated. */
export function useBreakpoint(): BreakpointState {
  const { width } = useWindowDimensions();
  return getBreakpoints(width);
}
