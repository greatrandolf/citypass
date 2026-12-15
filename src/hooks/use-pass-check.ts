import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useScanHistory } from '@/hooks/use-scan-history';
import {
  AUTH_ERROR_MESSAGES,
  SCAN_ERROR_MESSAGES,
  locationService,
  ScanError,
  scanService,
  type PrintedCard,
  type ScanResult,
} from '@/services';

export type PassCheck = {
  /** True while a check is in flight. */
  checking: boolean;
  /** The last check's failure message (network/server), or null. */
  error: string | null;
  clearError: () => void;
  /**
   * Runs one check and adds the result to history. Resolves with the result, or null when it failed
   * (the error is set; an unauthorized account is signed out with the not-authorized message).
   * `value` is the scanned QR; `printed` is the (normalized) Vendor ID typed from the card or the
   * details read from it; omit it for codes that are not CityPass-shaped.
   */
  check: (value: string, printed?: string | PrintedCard) => Promise<ScanResult | null>;
};

/** `invalid-argument` on a check of card details read from a photo (not a typed ID). */
export const CARD_CHECK_INVALID_MESSAGE = "Couldn't read the card. Retake the photo.";

/** Why a check went without a location: location not allowed or switched off, or no position in time. */
async function locationIssue(): Promise<'off' | 'no-fix'> {
  try {
    const [permission, enabled] = await Promise.all([locationService.getPermission(), locationService.servicesEnabled()]);
    return permission.status === 'granted' && enabled ? 'no-fix' : 'off';
  } catch {
    return 'off';
  }
}

/** Scanner check flow for scanned QR codes (with the printed card, when there is one). */
export function usePassCheck(): PassCheck {
  const { signOut } = useAuth();
  const { add } = useScanHistory();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const check = useCallback(
    async (value: string, printed?: string | PrintedCard) => {
      if (inFlight.current) return null;
      inFlight.current = true;
      setChecking(true);
      setError(null);
      try {
        // Where the check is made, for the off-site check (at most 4 s; none when not allowed).
        const location = await locationService.scanFix().catch(() => null);
        const checked = await scanService.verifyQr(value, printed, location);
        const result: ScanResult = location ? { ...checked, locationChecked: true } : { ...checked, locationChecked: false, locationIssue: await locationIssue() };
        add(result);
        return result;
      } catch (e) {
        if (e instanceof ScanError && e.code === 'not-authorized') {
          await signOut(AUTH_ERROR_MESSAGES['not-authorized']);
          return null;
        }
        if (e instanceof ScanError && e.code === 'invalid-id') {
          // The card details came from OCR, so the typed-ID hint would be misleading.
          setError(typeof printed === 'object' ? CARD_CHECK_INVALID_MESSAGE : e.message);
        } else {
          setError(SCAN_ERROR_MESSAGES.network);
        }
        return null;
      } finally {
        inFlight.current = false;
        setChecking(false);
      }
    },
    [add, signOut],
  );

  const clearError = useCallback(() => setError(null), []);
  return { checking, error, clearError, check };
}
