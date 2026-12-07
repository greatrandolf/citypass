import { Breakpoints, getBreakpoints } from '../breakpoints';

describe('getBreakpoints', () => {
  it.each([
    [320, true, false],
    [359, true, false],
    [360, false, false],
    [430, false, false],
    [599, false, false],
    [600, false, true],
    [1280, false, true],
  ])('%i px: narrow=%p wide=%p', (width, isNarrow, isWide) => {
    expect(getBreakpoints(width)).toEqual({ width, isNarrow, isWide });
  });

  it('exposes the thresholds', () => {
    expect(Breakpoints).toEqual({ narrow: 360, wide: 600 });
  });
});
