/** Layout breakpoints (window width, px). Re-exported by `src/constants/theme.ts`. */
export const Breakpoints = {
  /** < 360: the smallest phones (320 px); tighter page padding. */
  narrow: 360,
  /** >= 600: tablets and desktop web; content sits in a centred column. */
  wide: 600,
} as const;

export type BreakpointState = {
  width: number;
  isNarrow: boolean;
  isWide: boolean;
};

export function getBreakpoints(width: number): BreakpointState {
  return {
    width,
    isNarrow: width < Breakpoints.narrow,
    isWide: width >= Breakpoints.wide,
  };
}
