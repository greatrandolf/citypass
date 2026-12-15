/** qr-public-page AC1/AC2: the token in a scanned QR text. */
import { cityPassToken } from '@/utils/qr-payload';

const TOKEN = 'CP1.eyJpZCI6IkNFQi1WTkQtMjAyNi0wNDE4In0.c2ln-bmF0_dXJl';

describe('cityPassToken', () => {
  it('returns a plain token unchanged', () => {
    expect(cityPassToken(TOKEN)).toBe(TOKEN);
  });

  it.each([
    `https://cebucitypass.com/v#${TOKEN}`,
    `https://citypass-portal.expo.app/v#${TOKEN}`,
    // qr-link-web-app: cards printed from 2026-12-09 link to the Firebase Hosting address.
    `https://citypass-29c3b.web.app/v#${TOKEN}`,
    // qr-link-cebu-domain: cards printed from 2026-12-10 link to the city domain.
    `https://cebu.citypass.ph/v#${TOKEN}`,
    `http://192.168.1.20:8081/v#${TOKEN}`,
    `HTTPS://EXAMPLE.TEST#${TOKEN}`,
    `https://example.test/any/other/path?x=1#${TOKEN}`,
  ])('returns the token of %p, whatever the host or path', (link) => {
    expect(cityPassToken(link)).toBe(TOKEN);
  });

  it.each([
    '',
    'not a token',
    'https://example.test/v',
    'https://example.test/v#',
    `https://example.test/activate#token=${'a'.repeat(43)}`,
    `https://example.test/activate#token=${TOKEN}`,
    `https://example.test/v?t=${TOKEN}`,
    `https://example.test/${TOKEN}`,
    'https://example.test/v#CP1.only-two',
    'https://example.test/v#CP2.a.b',
    'https://example.test/v#CP1.a.b.c',
    `citypass://v#${TOKEN}`,
    `see https://example.test/v#${TOKEN}`,
    `#${TOKEN}`,
  ])('null for %p', (text) => {
    expect(cityPassToken(text)).toBeNull();
  });
});
