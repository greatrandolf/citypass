/**
 * Reads the vendor ID from a CityPass QR token (`CP1.<base64url JSON>.<signature>`) WITHOUT
 * verifying it. Display only: the result screen shows it on the "Unverified QR Payload" card when
 * the server found no vendor. The server alone decides validity.
 */
import { isVendorIdFormat } from './vendor-id';

function base64UrlDecode(value: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  try {
    // The payload is ASCII JSON, so the decoded byte string is the text.
    return globalThis.atob(base64);
  } catch {
    return null;
  }
}

/**
 * True when `text` has the CityPass token shape `CP1.<part>.<part>` (three non-empty dot-separated
 * parts). Shape only: the payload and signature are checked by the server. The scanner asks for
 * the printed Vendor ID only for CityPass-shaped codes; anything else is sent straight to the
 * server, which records it as `tampered`.
 */
export function isCityPassShaped(text: string): boolean {
  const parts = text.split('.');
  return parts.length === 3 && parts[0] === 'CP1' && parts[1].length > 0 && parts[2].length > 0;
}

/** An `http(s)` link and its fragment (the part after the first `#`). */
const LINK_WITH_FRAGMENT = /^https?:\/\/[^\s#]+#(.+)$/i;

/**
 * The CityPass token in a scanned QR text: the text itself (`CP1.x.y`), or the fragment of a link
 * (`https://<any host>/v#CP1.x.y`, which a normal phone camera opens as the vendor's public page).
 * Null for anything else. The host is ignored on purpose: the server checks the token's signature,
 * and cards keep working if the public page moves to another address.
 */
export function cityPassToken(text: string): string | null {
  if (isCityPassShaped(text)) return text;
  const fragment = LINK_WITH_FRAGMENT.exec(text)?.[1];
  return fragment && isCityPassShaped(fragment) ? fragment : null;
}

/** The `id` in the token payload when it is a well-formed vendor ID, else null. */
export function unverifiedVendorId(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'CP1') return null;
  const json = base64UrlDecode(parts[1]);
  if (!json) return null;
  try {
    const payload: unknown = JSON.parse(json);
    if (payload && typeof payload === 'object' && 'id' in payload && typeof payload.id === 'string') {
      return isVendorIdFormat(payload.id) ? payload.id : null;
    }
  } catch {
    return null;
  }
  return null;
}
