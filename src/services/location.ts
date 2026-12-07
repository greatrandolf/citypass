/**
 * Foreground location for the check-in screen only (plan M6), a thin wrapper over expo-location
 * (SDK 58): `requestForegroundPermissionsAsync` (Android `android.accuracy` 'fine' | 'coarse'),
 * `hasServicesEnabledAsync`, and `watchPositionAsync` with `LocationSubscription.remove`. No
 * background location. Nothing here runs at import time. Web: `location.web.ts` (unsupported).
 */
import * as Location from 'expo-location';
import { Linking } from 'react-native';

import type { LocationFix } from '@/utils/location-fix';

export type LocationPermission = {
  status: 'granted' | 'denied' | 'undetermined';
  canAskAgain: boolean;
  /** False when only approximate location was granted (Android 12+ "Approximate", iOS "reduced"). */
  precise: boolean;
};

export type LocationWatch = { remove(): void };

export type LocationService = {
  /** False on web: check-ins are Android-only. */
  supported: boolean;
  getPermission(): Promise<LocationPermission>;
  requestPermission(): Promise<LocationPermission>;
  servicesEnabled(): Promise<boolean>;
  /** High-accuracy updates while subscribed. `onError` gets a short reason (never coordinates). */
  watch(onFix: (fix: LocationFix) => void, onError: (reason: string) => void): Promise<LocationWatch>;
  openSettings(): Promise<void>;
};

function toPermission(res: Location.LocationPermissionResponse): LocationPermission {
  const precise = res.android?.accuracy !== 'coarse' && res.ios?.accuracy !== 'reduced';
  return { status: res.status as LocationPermission['status'], canAskAgain: res.canAskAgain, precise };
}

export function toLocationFix(location: Location.LocationObject): LocationFix {
  return {
    lat: location.coords.latitude,
    lng: location.coords.longitude,
    accuracyM: location.coords.accuracy ?? null,
    timestamp: location.timestamp,
    mocked: location.mocked === true,
  };
}

export const locationService: LocationService = {
  supported: true,
  async getPermission() {
    return toPermission(await Location.getForegroundPermissionsAsync());
  },
  async requestPermission() {
    return toPermission(await Location.requestForegroundPermissionsAsync());
  },
  servicesEnabled() {
    return Location.hasServicesEnabledAsync();
  },
  watch(onFix, onError) {
    return Location.watchPositionAsync(
      // Every second, no distance filter: the panel shows the accuracy improving.
      { accuracy: Location.Accuracy.Highest, timeInterval: 1000, distanceInterval: 0 },
      (location) => onFix(toLocationFix(location)),
      (reason) => onError(typeof reason === 'string' ? reason : 'Location error'),
    );
  },
  openSettings() {
    return Linking.openSettings();
  },
};
