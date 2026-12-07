import { createScanGate, REPEAT_WINDOW_MS } from '@/utils/scan-gate';

describe('createScanGate', () => {
  function gate() {
    let t = 0;
    const g = createScanGate(() => t);
    return { g, advance: (ms: number) => (t += ms) };
  }

  it('accepts one code and nothing else while busy', () => {
    const { g } = gate();
    expect(g.accept('A')).toBe(true);
    expect(g.busy).toBe(true);
    expect(g.accept('A')).toBe(false);
    expect(g.accept('B')).toBe(false);
  });

  it('ignores the same code for 3 s after the check finished; other codes right away', () => {
    const { g, advance } = gate();
    g.accept('A');
    advance(5000); // a slow check
    g.release();
    advance(REPEAT_WINDOW_MS - 1);
    expect(g.accept('A')).toBe(false);
    advance(1);
    expect(g.accept('A')).toBe(true);
    g.release();
    expect(g.accept('B')).toBe(true);
  });

  it('ignores empty data', () => {
    expect(gate().g.accept('')).toBe(false);
  });

  it('the window is 3 s', () => {
    expect(REPEAT_WINDOW_MS).toBe(3000);
  });
});
