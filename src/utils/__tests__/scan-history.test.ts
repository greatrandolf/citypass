import type { ScanResult } from '@/services/scans';
import { addScan, markRecorded, MAX_HISTORY } from '@/utils/scan-history';

const result = (n: number): ScanResult => ({
  scanId: `s${n}`,
  status: 'valid',
  method: 'qr',
  vendor: null,
  checkedId: null,
  checkedAt: '2026-11-25T03:00:00.000Z',
  printedId: null,
});

describe('scan history', () => {
  it('keeps the newest first and at most 50', () => {
    let list: ScanResult[] = [];
    for (let n = 1; n <= 55; n++) list = addScan(list, result(n));
    expect(MAX_HISTORY).toBe(50);
    expect(list).toHaveLength(50);
    expect(list[0].scanId).toBe('s55');
    expect(list[49].scanId).toBe('s6');
  });

  it('replaces an entry with the same scanId', () => {
    const list = addScan(addScan([], result(1)), { ...result(1), status: 'expired' });
    expect(list).toHaveLength(1);
    expect(list[0].status).toBe('expired');
  });

  it('marks one result as recorded', () => {
    const list = markRecorded([result(1), result(2)], 's2', { action: 'inspected', actionAt: 'x' });
    expect(list[0].recorded).toBeUndefined();
    expect(list[1].recorded).toEqual({ action: 'inspected', actionAt: 'x' });
  });
});
