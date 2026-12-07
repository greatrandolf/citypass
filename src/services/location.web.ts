/** Web: check-ins are Android-only (plan M9). Nothing asks for the browser location. */
import type { LocationService } from './location';

export type { LocationPermission, LocationService, LocationWatch } from './location';

const UNSUPPORTED = 'Check-ins are available in the Android app.';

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
};
