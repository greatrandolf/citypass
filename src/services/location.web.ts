/** Web: check-ins are Android-only (plan M9) and reports carry no location. Nothing asks for the browser location. */
import type { LocationService } from './location';

export type { LocationPermission, LocationService, LocationWatch } from './location';

const UNSUPPORTED = 'Check-ins are available in the Android app.';

/** Same text as native; CI Location never asks for location on web. */
export const CI_LOCATION_RATIONALE = {
  title: "Verify the vendor's store location",
  message:
    "CityPass Verifier uses your precise location to set the vendor's business location while you stand at their store. It is saved with your name and a storefront photo, and is later used for the 300 m off-site check.",
  continue: 'Continue',
} as const;

/** Web: CI Location is Android-only; nothing is explained or asked. */
export async function explainCiLocationOnce(): Promise<void> {
  // No-op.
}

export const locationService: LocationService = {
  supported: false,
  async getPermission() {
    return { status: 'denied', canAskAgain: false, precise: false };
  },
  async requestPermission() {
    return { status: 'denied', canAskAgain: false, precise: false };
  },
  async servicesEnabled() {
    return false;
  },
  async watch() {
    throw new Error(UNSUPPORTED);
  },
  async openSettings() {
    // No app settings page on web.
  },
  async currentFix() {
    // Reports from the web app carry no location (inspector-reports-log D9).
    return null;
  },
  async scanFix() {
    // The off-site check needs the Android app's location; web checks carry none.
    return null;
  },
  warmScanFix() {
    return () => undefined;
  },
};
