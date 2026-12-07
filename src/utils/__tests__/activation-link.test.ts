import { parseActivationText } from '@/utils/activation-link';

const TOKEN = 'Ab3_-'.padEnd(43, 'x');

describe('parseActivationText (UA25)', () => {
  it('accepts /activate#token=<43 base64url> on any http(s) host', () => {
    expect(parseActivationText(`https://any.host/activate#token=${TOKEN}`)).toBe(TOKEN);
    expect(parseActivationText(`http://localhost:8081/activate#token=${TOKEN}`)).toBe(TOKEN);
    expect(parseActivationText(`  https://portal.example.test/activate/#token=${TOKEN}  `)).toBe(TOKEN);
  });

  it.each([
    ['a vendor token', 'CP1.eyJ2IjoxfQ.c2ln'],
    ['another path', `https://any.host/vendors#token=${TOKEN}`],
    ['a query string instead of a fragment', `https://any.host/activate?token=${TOKEN}`],
    ['a short token', `https://any.host/activate#token=${TOKEN.slice(1)}`],
    ['a long token', `https://any.host/activate#token=${TOKEN}x`],
    ['plain text', 'hello world'],
    ['another scheme', `citypass://activate#token=${TOKEN}`],
    ['empty', ''],
  ])('rejects %s', (_label, text) => {
    expect(parseActivationText(text)).toBeNull();
  });
});
