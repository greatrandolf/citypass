/**
 * card-read-progress Amendment A (CRP28, CRP31, CRP32; CRP14, CRP17, CRP19-CRP23 as amended): the
 * floating green progress bar shown on the camera while the card is read. No checklist.
 * Real Reanimated (its JS implementation in Jest); only `useReducedMotion` is switched.
 */
import { act, render, screen } from '@testing-library/react-native';
import { getAnimatedStyle as getAnimatedStyleUntyped } from 'react-native-reanimated';

import { Colors, Motion } from '@/constants/theme';
import type { CardField } from '@/services/scans';
import { progressOf } from '@/utils/card-read-progress';
import { CARD_FIELDS } from '@/utils/scan-status';

import { CARD_READ_PROGRESS_LABEL, CardReadProgress, PROGRESS_FILL_MS } from '@/screens/scanner/Scanner/CardReadProgress';

import { setOsColorScheme } from '../../../../../jest/os-color-scheme';

// Node built-ins for the source-rule checks (CRP17, CRP23, CRP32), typed locally: @types/node is
// not a dependency of this app.
const { readFileSync, readdirSync } = jest.requireActual<{
  readFileSync: (file: string, encoding: 'utf8') => string;
  readdirSync: (dir: string) => string[];
}>('fs');
const { join } = jest.requireActual<{ join: (...parts: string[]) => string }>('path');
declare const __dirname: string;

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReduceMotion,
}));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual<typeof import('../../../../../jest/os-color-scheme')>('../../../../../jest/os-color-scheme').colorSchemeModule,
);

type AnimatedStyle = { width?: string };
// TypeScript resolves Reanimated's web stub (no args, returns void); Jest runs the native jestUtils one.
const getAnimatedStyle = getAnimatedStyleUntyped as unknown as (component: object) => AnimatedStyle;

const FIELDS = CARD_FIELDS.map((c) => c.field);
const first = (n: number): CardField[] => FIELDS.slice(0, n);

const fillWidth = () => getAnimatedStyle(screen.getByTestId('card-read-progress-fill')).width;
const percentOf = (width: string | undefined) => parseFloat(String(width));
const advance = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const ONE_FRAME = 16;
const SOURCE = join(__dirname, '../CardReadProgress/CardReadProgress.tsx');
/** `rgba(r, g, b, a)` with 0 < a < 1. */
const isTranslucent = (colour: string) => {
  const m = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)$/.exec(colour);
  return m !== null && Number(m[1]) > 0 && Number(m[1]) < 1;
};
/** Every host element in the tree under `node` with a live-region prop. */
function liveRegions(node: ReturnType<typeof screen.getByTestId>) {
  const found: ReturnType<typeof screen.getByTestId>[] = [];
  const walk = (n: ReturnType<typeof screen.getByTestId>) => {
    if (n.props.accessibilityLiveRegion || n.props['aria-live']) found.push(n);
    for (const child of n.children) if (typeof child !== 'string') walk(child as ReturnType<typeof screen.getByTestId>);
  };
  walk(node);
  return found;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
});
afterEach(async () => {
  jest.useRealTimers();
  await act(async () => setOsColorScheme('light'));
});

describe('floating bar accessibility (CRP32, CRP14)', () => {
  it.each([0, 1, 2, 3, 4, 5])('%i of 5 read: progressbar role, label and value; percentage shown', async (n) => {
    await render(<CardReadProgress readFields={first(n)} />);
    const bar = screen.getByTestId('card-read-progress');
    const { percent } = progressOf(n);
    expect(bar).toHaveProp('accessible', true);
    expect(bar).toHaveProp('accessibilityRole', 'progressbar');
    expect(bar).toHaveProp('accessibilityLabel', CARD_READ_PROGRESS_LABEL);
    expect(CARD_READ_PROGRESS_LABEL).toBe('Card details read');
    expect(bar).toHaveProp('accessibilityValue', { min: 0, max: 100, now: percent, text: `${n} of 5 details read` });
    expect(screen.getByRole('progressbar', { name: 'Card details read' })).toBe(bar);
    expect(screen.getByTestId('card-read-float')).toContainElement(bar);
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent(`${percent}%`, { exact: true });
  });

  it('is not a live region and makes no announcements', async () => {
    expect(readFileSync(SOURCE, 'utf8')).not.toMatch(/accessibilityLiveRegion|announceForAccessibility|aria-live/);
    await render(<CardReadProgress readFields={first(3)} />);
    expect(liveRegions(screen.getByTestId('card-read-float'))).toEqual([]);
  });
});

describe('floating bar look (CRP28, CRP29)', () => {
  it.each(['light', 'dark'] as const)('%s scheme: green theme.success fill on a translucent track, pill shaped', async (scheme) => {
    await act(async () => setOsColorScheme(scheme));
    const theme = Colors[scheme];
    await render(<CardReadProgress readFields={['vendorId']} />);
    expect(screen.getByTestId('card-read-progress-fill')).toHaveStyle({ backgroundColor: theme.success, borderRadius: 9999 });
    expect(theme.success).toBe(scheme === 'light' ? '#166534' : '#86EFAC');
    const track = screen.getByTestId('card-read-progress');
    expect(track).toHaveStyle({ backgroundColor: theme.scrim, borderRadius: 9999 });
    expect(isTranslucent(theme.scrim)).toBe(true);
    // The percentage sits on an opaque pill (like the viewfinder's other pills), legible over video.
    expect(screen.getByTestId('card-read-percent')).toHaveStyle({
      backgroundColor: theme.inverseSurface,
      color: theme.inverseOnSurface,
      borderRadius: 9999,
    });
  });

  it('is never touchable (pointerEvents none)', async () => {
    await render(<CardReadProgress readFields={first(2)} />);
    expect(screen.getByTestId('card-read-float')).toHaveProp('pointerEvents', 'none');
  });

  it('only the bar and the percentage: no checklist rows, count line or helper text', async () => {
    await render(<CardReadProgress readFields={first(2)} />);
    expect(screen.queryByTestId('card-read-fields')).toBeNull();
    expect(screen.queryByTestId('card-read-count')).toBeNull();
    expect(screen.queryByTestId('card-read-meaning')).toBeNull();
    expect(screen.queryByTestId(/^card-read-(field|tick|unread)-/)).toBeNull();
    expect(screen.queryByText(/Not read yet|details read|Vendor ID|Read means/)).toBeNull();
    expect(screen.getByTestId('card-read-float')).toHaveTextContent('40%', { exact: true });
  });

  it('no colour literals in CardCapture/ or CardReadProgress/', () => {
    const dirs = [join(__dirname, '../CardCapture'), join(__dirname, '../CardReadProgress')];
    const files = dirs.flatMap((dir) => readdirSync(dir).map((f) => join(dir, f))).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const file of files) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|'(white|black|red|green|blue|gray|grey)'/);
    }
  });
});

describe('bar animation (CRP31; CRP19, CRP20, CRP22, CRP23)', () => {
  it('animates the fill up to the new percentage (CRP19)', async () => {
    const { rerender } = await render(<CardReadProgress readFields={first(1)} />);
    expect(fillWidth()).toBe('20%');
    await rerender(<CardReadProgress readFields={first(3)} />);
    await advance(ONE_FRAME);
    const mid = percentOf(fillWidth());
    expect(mid).toBeGreaterThan(20);
    expect(mid).toBeLessThan(60);
    await advance(PROGRESS_FILL_MS + 50);
    expect(fillWidth()).toBe('60%');
  });

  it.each([0, 1, 2, 3, 4, 5])('the animation ends at readProgress().percent for %i read', async (n) => {
    const { rerender } = await render(<CardReadProgress readFields={[]} />);
    await rerender(<CardReadProgress readFields={first(n)} />);
    await advance(PROGRESS_FILL_MS + 50);
    expect(fillWidth()).toBe(`${progressOf(n).percent}%`);
  });

  it('jumps straight to the value with reduced motion (CRP20)', async () => {
    mockReduceMotion = true;
    const { rerender } = await render(<CardReadProgress readFields={first(1)} />);
    await rerender(<CardReadProgress readFields={first(3)} />);
    await advance(ONE_FRAME);
    expect(fillWidth()).toBe('60%');
  });

  it.each([false, true])('never animates backwards (reduced motion %s) (CRP22)', async (reduced) => {
    mockReduceMotion = reduced;
    const { rerender } = await render(<CardReadProgress readFields={first(3)} />);
    expect(fillWidth()).toBe('60%');
    await rerender(<CardReadProgress readFields={first(1)} />);
    await advance(ONE_FRAME);
    expect(fillWidth()).toBe('20%');
    await rerender(<CardReadProgress readFields={[]} />);
    await advance(ONE_FRAME);
    expect(fillWidth()).toBe('0%');
  });

  it('frozen keeps the bar and percentage at the values when it froze', async () => {
    const { rerender } = await render(<CardReadProgress readFields={first(3)} />);
    await rerender(<CardReadProgress readFields={first(3)} frozen />);
    await rerender(<CardReadProgress readFields={first(1)} frozen />);
    await advance(ONE_FRAME);
    expect(fillWidth()).toBe('60%');
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent('60%');
  });

  it('freezing in the same render as the last read shows that read (and still animates to it)', async () => {
    const { rerender } = await render(<CardReadProgress readFields={first(4)} />);
    await rerender(<CardReadProgress readFields={first(5)} frozen />);
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent('100%');
    await advance(ONE_FRAME);
    expect(percentOf(fillWidth())).toBeLessThan(100);
    await advance(PROGRESS_FILL_MS + 50);
    expect(fillWidth()).toBe('100%');
    await rerender(<CardReadProgress readFields={first(2)} frozen />);
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent('100%');
    expect(screen.getByTestId('card-read-progress')).toHaveProp('accessibilityValue', expect.objectContaining({ now: 100 }));
    // Unfrozen again (Try again resets): follows the props.
    await rerender(<CardReadProgress readFields={[]} />);
    expect(screen.getByTestId('card-read-percent')).toHaveTextContent('0%');
  });

  it('motion limits: 300 ms eased-out tween, no spring or loop (CRP23)', () => {
    expect(PROGRESS_FILL_MS).toBe(Motion.progressFill);
    expect(PROGRESS_FILL_MS).toBe(300);
    const source = readFileSync(SOURCE, 'utf8');
    expect(source).toMatch(/Easing\.out\(Easing\.cubic\)/);
    expect(source).toMatch(/useSharedValue/);
    expect(source).toMatch(/useAnimatedStyle/);
    expect(source).toMatch(/withTiming/);
    expect(source).not.toMatch(/withSpring|withRepeat|withSequence|withDecay|setInterval|requestAnimationFrame/);
  });
});
