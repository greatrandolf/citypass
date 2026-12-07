import { isCityPassShaped, unverifiedVendorId } from '@/utils/qr-payload';

const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (payload: object | string) =>
  `CP1.${b64url(typeof payload === 'string' ? payload : JSON.stringify(payload))}.c2lnbmF0dXJl`;

describe('unverifiedVendorId', () => {
  it('reads the id from a CP1 token payload', () => {
    expect(unverifiedVendorId(token({ v: 1, kid: 'k', t: 'vendor', id: 'CEB-VND-2026-0418', exp: '2027-11-24', iat: 1 }))).toBe(
      'CEB-VND-2026-0418',
    );
  });

  it.each([
    ['not a token'],
    ['CP2.e30.sig'],
    ['CP1.@@@.sig'],
    [token('not json')],
    [token({ id: 'DROP TABLE' })],
    [token({ id: 42 })],
    [token([])],
  ])('null for %p', (value) => {
    expect(unverifiedVendorId(value)).toBeNull();
  });
});

describe('isCityPassShaped', () => {
  it('true for CP1 with three non-empty parts (payload and signature are checked by the server)', () => {
    expect(isCityPassShaped(token({ id: 'CEB-VND-2026-0418' }))).toBe(true);
    expect(isCityPassShaped('CP1.x.y')).toBe(true);
  });

  it.each(['', 'not a token', 'https://example.test/qr', 'CP2.e30.sig', 'CP1.e30', 'CP1..sig', 'CP1.e30.', 'CP1.a.b.c', 'cp1.e30.sig'])(
    'false for %p',
    (value) => {
      expect(isCityPassShaped(value)).toBe(false);
    },
  );
});
