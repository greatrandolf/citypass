/**
 * Activation QR / link parsing. The portal encodes `<portal origin>/activate#token=<token>`; any
 * http(s) host is accepted because the token is only ever redeemed against our backend. Parsed
 * with a pattern rather than `URL` (React Native's URL lacks some getters). Pure.
 */
const LINK = /^https?:\/\/[^/?#\s]+\/activate\/?#(.*)$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The activation token in a scanned QR or a pasted link, or null for anything else. */
export function parseActivationText(text: string | null | undefined): string | null {
  const match = LINK.exec(text?.trim() ?? '');
  if (!match) return null;
  for (const part of match[1].split('&')) {
    const [key, value] = part.split('=');
    if (key === 'token') return value && TOKEN.test(value) ? value : null;
  }
  return null;
}
