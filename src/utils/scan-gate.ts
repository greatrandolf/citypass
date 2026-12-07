/**
 * Decides which camera barcode events start a check. The camera reports the same QR many times a
 * second, so: nothing is accepted while a check runs, and a code equal to the last accepted one is
 * ignored for `repeatMs` after it was accepted or its check finished.
 */
export type ScanGate = {
  /** True when `data` should start a check (the gate is then busy until `release`). */
  accept(data: string): boolean;
  /** The check finished (success or failure): accept codes again. */
  release(): void;
  readonly busy: boolean;
};

export const REPEAT_WINDOW_MS = 3000;

export function createScanGate(now: () => number = Date.now, repeatMs: number = REPEAT_WINDOW_MS): ScanGate {
  let busy = false;
  let last: { data: string; at: number } | null = null;
  return {
    accept(data) {
      if (busy || !data) return false;
      const t = now();
      if (last && last.data === data && t - last.at < repeatMs) return false;
      busy = true;
      last = { data, at: t };
      return true;
    },
    release() {
      busy = false;
      if (last) last = { data: last.data, at: now() };
    },
    get busy() {
      return busy;
    },
  };
}
