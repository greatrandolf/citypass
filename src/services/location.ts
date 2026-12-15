/**
 * Foreground location, a thin wrapper over expo-location (SDK 58): for the check-in screen (plan M6)
 * `requestForegroundPermissionsAsync` (Android `android.accuracy` 'fine' | 'coarse'),
 * `hasServicesEnabledAsync`, and `watchPositionAsync` with `LocationSubscription.remove`; for a
 * report (inspector-reports-log D9) one best-effort fix with `getLastKnownPositionAsync({ maxAge })`
 * or `getCurrentPositionAsync({ accuracy })`. No background location. Nothing here runs at import
 * time. Web: `location.web.ts` (unsupported).
 */
import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

import type { ReportLocation } from '@/services/scans';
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
  /**
   * One fix for a report (D9), or null. Never throws and never takes longer than `timeoutMs` once
   * permission is known. Asks for permission only while it is undetermined (so a denial is never
   * asked again); a last known fix up to 2 minutes old is used first. Rounded to 5 decimals.
   */
  currentFix(timeoutMs?: number): Promise<ReportLocation | null>;
  /**
   * One fix sent with a QR check for the off-site check (off-site-vending-report), or null. While
   * the permission is undetermined it explains why (SCAN_LOCATION_RATIONALE) and asks once; never
   * asks after a denial. A last known fix up to 2 minutes old first; the fix itself never takes
   * longer than `timeoutMs`; never throws.
   */
  scanFix(timeoutMs?: number): Promise<ReportLocation | null>;
  /**
   * While the scanner is open: keeps a recent position ready for `scanFix` (a first fix can take
   * longer than a check may wait). Only when location is already allowed; never asks. Returns stop.
   */
  warmScanFix(): () => void;
};

/** A QR check never waits longer than this for a location. */
export const SCAN_FIX_TIMEOUT_MS = 4000;

/** A last known fix up to this old is good enough for a report. */
export const REPORT_FIX_MAX_AGE_MS = 2 * 60 * 1000;
/** A report never waits longer than this for a fix. */
export const REPORT_FIX_TIMEOUT_MS = 5000;
/** Fixes less accurate than this are not sent (the server refuses them). */
export const REPORT_FIX_MAX_ACCURACY_M = 5000;

const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** A report location from a fix (5 decimals, accuracy to 0.1 m), or null when it is unusable. */
export function toReportLocation(location: Location.LocationObject | null): ReportLocation | null {
  if (!location) return null;
  const { latitude: lat, longitude: lng, accuracy } = location.coords;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const out: ReportLocation = { lat: round(lat, 5), lng: round(lng, 5) };
  if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0) {
    if (accuracy > REPORT_FIX_MAX_ACCURACY_M) return null;
    out.accuracyM = round(accuracy, 1);
  }
  return out;
}

/** The short in-app reason shown before the system location prompt for a report (plan D9). */
export const REPORT_LOCATION_RATIONALE = {
  title: 'Add where this report was made',
  message:
    'CityPass Verifier can add your location to this report so the office knows where the problem was found. It is optional: the report is sent either way.',
  continue: 'Continue',
} as const;

/** Shown once before the first QR check asks for location (off-site-vending-report). */
export const SCAN_LOCATION_RATIONALE = {
  title: "Check the vendor's designated area",
  message:
    "CityPass Verifier uses your location when you scan an ID to check that the vendor is selling within 300 m of their registered business location. A vendor outside it is logged to Inspection Reports.",
  continue: 'Continue',
} as const;

/** Shown once before CI Location asks for location (ci-location-verification). */
export const CI_LOCATION_RATIONALE = {
  title: "Verify the vendor's store location",
  message:
    "CityPass Verifier uses your precise location to set the vendor's business location while you stand at their store. It is saved with your name and a storefront photo, and is later used for the 300 m off-site check.",
  continue: 'Continue',
} as const;

/**
 * CI Location: explains why location is needed before the system prompt. Shows the Alert (and
 * resolves when it is acknowledged) only while the permission is undetermined and can be asked;
 * otherwise resolves at once. Never asks for the permission itself (`useLocationFix` does).
 */
export async function explainCiLocationOnce(): Promise<void> {
  let permission: Location.LocationPermissionResponse;
  try {
    permission = await Location.getForegroundPermissionsAsync();
  } catch {
    return;
  }
  if (permission?.status !== 'undetermined' || !permission.canAskAgain) return;
  await new Promise<void>((resolve) => {
    Alert.alert(CI_LOCATION_RATIONALE.title, CI_LOCATION_RATIONALE.message, [{ text: CI_LOCATION_RATIONALE.continue, onPress: () => resolve() }], {
      cancelable: false,
    });
  });
}

function explainScanLocation(): Promise<void> {
  return new Promise((resolve) => {
    Alert.alert(SCAN_LOCATION_RATIONALE.title, SCAN_LOCATION_RATIONALE.message, [{ text: SCAN_LOCATION_RATIONALE.continue, onPress: () => resolve() }], {
      cancelable: false,
    });
  });
}

/** Shows the reason and resolves when it is acknowledged (fix cycle 1, defect 7). */
function explainReportLocation(): Promise<void> {
  return new Promise((resolve) => {
    Alert.alert(REPORT_LOCATION_RATIONALE.title, REPORT_LOCATION_RATIONALE.message, [{ text: REPORT_LOCATION_RATIONALE.continue, onPress: () => resolve() }], {
      cancelable: false,
    });
  });
}

/**
 * Permission for a report fix: granted as is; asked once while undetermined, after a short in-app
 * reason; never asked after a denial.
 */
async function reportPermissionGranted(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.status === 'granted') return true;
  if (current.status !== 'undetermined' || !current.canAskAgain) return false;
  await explainReportLocation();
  const asked = await Location.requestForegroundPermissionsAsync();
  return asked.status === 'granted';
}

/** Races `read` against a timer (expo-location has no timeout option); null on timeout or error. */
async function withTimeout(read: () => Promise<ReportLocation | null>, timeoutMs: number): Promise<ReportLocation | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([read().catch(() => null), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The newest position seen while the scanner was open (warmScanFix), with when it was taken. */
let warmFix: { location: ReportLocation; at: number } | null = null;

function freshWarmFix(): ReportLocation | null {
  return warmFix && Date.now() - warmFix.at <= REPORT_FIX_MAX_AGE_MS ? warmFix.location : null;
}

/** Test hook: forgets the warmed-up position. */
export function resetWarmScanFix(): void {
  warmFix = null;
}

async function readReportFix(): Promise<ReportLocation | null> {
  // A failed last-known read still tries a current fix.
  const last = toReportLocation(await Location.getLastKnownPositionAsync({ maxAge: REPORT_FIX_MAX_AGE_MS }).catch(() => null));
  if (last) return last;
  return toReportLocation(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
}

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
  async currentFix(timeoutMs = REPORT_FIX_TIMEOUT_MS) {
    try {
      if (!(await reportPermissionGranted())) return null;
      // expo-location has no timeout option: race the fix against a timer (D9).
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      });
      try {
        return await Promise.race([readReportFix().catch(() => null), timeout]);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Location is best effort: a report is never blocked by it.
      return null;
    }
  },
  async scanFix(timeoutMs = SCAN_FIX_TIMEOUT_MS) {
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission?.status === 'undetermined' && permission.canAskAgain) {
        await explainScanLocation();
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (permission?.status !== 'granted') return null;
      const warm = freshWarmFix();
      if (warm) return warm;
      return await withTimeout(readReportFix, timeoutMs);
    } catch {
      // Best effort: a check is never blocked by location.
      return null;
    }
  },
  warmScanFix() {
    let stopped = false;
    let subscription: { remove: () => void } | null = null;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (stopped || permission?.status !== 'granted') return;
        const keep = (location: Location.LocationObject | null) => {
          const fix = toReportLocation(location);
          if (fix) warmFix = { location: fix, at: location?.timestamp ?? Date.now() };
        };
        keep(await Location.getLastKnownPositionAsync({ maxAge: REPORT_FIX_MAX_AGE_MS }).catch(() => null));
        if (stopped) return;
        const watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 10 }, keep);
        if (stopped) watch.remove();
        else subscription = watch;
      } catch {
        // Best effort: scanFix still tries on its own.
      }
    })();
    return () => {
      stopped = true;
      subscription?.remove();
      subscription = null;
    };
  },
};
