/**
 * TEST-ONLY mock of the location module (wired in `jest.setup.tsx`). Permission, location services
 * and watched fixes are controllable; every call is recorded so tests can check the permission is
 * only requested on the check-in screen and every subscription is removed.
 */
type FakePermission = {
  status: 'granted' | 'denied' | 'undetermined';
  granted: boolean;
  canAskAgain: boolean;
  expires: 'never';
  android?: { accuracy: 'fine' | 'coarse' | 'none' };
};

const GRANTED: FakePermission = { status: 'granted', granted: true, canAskAgain: true, expires: 'never', android: { accuracy: 'fine' } };

type Watch = { callback: (location: object) => void; remove: jest.Mock };

let permission: FakePermission = GRANTED;
let onRequest: FakePermission = GRANTED;
let servicesOn = true;
const watches: Watch[] = [];
/** One-shot fixes (reports): the last known fix, and the current fix (`'hang'` never resolves). */
let lastKnown: FakeFix | null = null;
let current: FakeFix | null | 'hang' = null;

export type FakeFix = { lat: number; lng: number; accuracy: number | null; timestamp?: number; mocked?: boolean };

const toLocationObject = (fix: FakeFix) => ({
  coords: { latitude: fix.lat, longitude: fix.lng, accuracy: fix.accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
  timestamp: fix.timestamp ?? Date.now(),
  mocked: fix.mocked ?? false,
});

const make = (next: Partial<FakePermission>): FakePermission => {
  const merged = { ...GRANTED, ...next };
  return { ...merged, granted: merged.status === 'granted' };
};

export const locationControl = {
  /** The current permission (also what `getForegroundPermissionsAsync` returns). */
  setPermission(next: Partial<FakePermission>) {
    permission = make(next);
  },
  /** What `requestForegroundPermissionsAsync` resolves to (default: granted, precise). */
  setRequestResult(next: Partial<FakePermission>) {
    onRequest = make(next);
  },
  setServicesEnabled(next: boolean) {
    servicesOn = next;
  },
  /** Delivers a fix to every active subscription (`timestamp` defaults to now). */
  emit(fix: FakeFix) {
    const location = toLocationObject(fix);
    for (const w of watches.filter((x) => x.remove.mock.calls.length === 0)) w.callback(location);
  },
  /** Subscriptions not removed yet. */
  activeWatches: () => watches.filter((w) => w.remove.mock.calls.length === 0).length,
  /** Subscriptions removed so far. */
  removedWatches: () => watches.filter((w) => w.remove.mock.calls.length > 0).length,
  /** What `getLastKnownPositionAsync` resolves to (default null: no recent fix). */
  setLastKnown(fix: FakeFix | null) {
    lastKnown = fix;
  },
  /** What `getCurrentPositionAsync` resolves to (default null); `'hang'` never resolves. */
  setCurrent(fix: FakeFix | null | 'hang') {
    current = fix;
  },
  reset() {
    lastKnown = null;
    current = null;
    permission = GRANTED;
    onRequest = GRANTED;
    servicesOn = true;
    watches.length = 0;
    locationModule.getForegroundPermissionsAsync.mockClear();
    locationModule.requestForegroundPermissionsAsync.mockClear();
    locationModule.hasServicesEnabledAsync.mockClear();
    locationModule.watchPositionAsync.mockClear();
    locationModule.getLastKnownPositionAsync.mockClear();
    locationModule.getCurrentPositionAsync.mockClear();
  },
};

export const locationModule = {
  __esModule: true,
  Accuracy: { Lowest: 1, Low: 2, Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
  getForegroundPermissionsAsync: jest.fn(async () => permission),
  requestForegroundPermissionsAsync: jest.fn(async () => {
    permission = onRequest;
    return onRequest;
  }),
  hasServicesEnabledAsync: jest.fn(async () => servicesOn),
  watchPositionAsync: jest.fn(async (_options: object, callback: (location: object) => void) => {
    const watch: Watch = { callback, remove: jest.fn() };
    watches.push(watch);
    return { remove: watch.remove };
  }),
  getLastKnownPositionAsync: jest.fn(async (_options?: object) => (lastKnown ? toLocationObject(lastKnown) : null)),
  getCurrentPositionAsync: jest.fn((_options?: object) => {
    if (current === 'hang') return new Promise<never>(() => undefined);
    return Promise.resolve(current ? toLocationObject(current) : null);
  }),
};
