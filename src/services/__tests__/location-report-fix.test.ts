/**
 * inspector-reports-log AC20 / D9: one best-effort fix for a report. expo-location is the Jest fake
 * (`jest/fakes/location.ts`); coordinates are synthetic.
 */
import { Alert } from 'react-native';

import { locationService, REPORT_LOCATION_RATIONALE, toReportLocation } from '@/services/location';

import { locationControl, locationModule } from '../../../jest/fakes/location';

const FIX = { lat: 10.2936149, lng: 123.9024512, accuracy: 12.34 };

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('granted with a recent last known fix: uses it (max age 2 min), rounded to 5 decimals, no prompt', async () => {
  locationControl.setLastKnown(FIX);
  expect(await locationService.currentFix()).toEqual({ lat: 10.29361, lng: 123.90245, accuracyM: 12.3 });
  expect(locationModule.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 120000 });
  expect(locationModule.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

it('no last known fix: one current fix with balanced accuracy', async () => {
  locationControl.setCurrent({ ...FIX, accuracy: null });
  expect(await locationService.currentFix()).toEqual({ lat: 10.29361, lng: 123.90245 });
  expect(locationModule.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3 });
});

it('denied: no fix and no prompt (a denial is never asked again)', async () => {
  locationControl.setPermission({ status: 'denied', canAskAgain: true });
  locationControl.setLastKnown(FIX);
  expect(await locationService.currentFix()).toBeNull();
  expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(locationModule.getLastKnownPositionAsync).not.toHaveBeenCalled();
});

it('undetermined: asks once; granted gives a fix; a denial then is not asked again', async () => {
  // The in-app reason (fix cycle 1, defect 7) is acknowledged; it is covered below.
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[0]?.onPress?.());
  locationControl.setPermission({ status: 'undetermined' });
  locationControl.setRequestResult({ status: 'denied', canAskAgain: true });
  expect(await locationService.currentFix()).toBeNull();
  expect(await locationService.currentFix()).toBeNull();
  expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);

  locationControl.reset();
  locationControl.setPermission({ status: 'undetermined' });
  locationControl.setLastKnown(FIX);
  expect(await locationService.currentFix()).toEqual({ lat: 10.29361, lng: 123.90245, accuracyM: 12.3 });
  expect(locationModule.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
});

it('no fix within the timeout: null after the timeout, never later', async () => {
  jest.useFakeTimers();
  locationControl.setCurrent('hang');
  let settled: unknown = 'pending';
  const pending = locationService.currentFix(5000).then((v) => (settled = v));
  await jest.advanceTimersByTimeAsync(4999);
  expect(settled).toBe('pending');
  await jest.advanceTimersByTimeAsync(1);
  await pending;
  expect(settled).toBeNull();
});

it('errors and unusable fixes give null, never a throw', async () => {
  locationModule.getForegroundPermissionsAsync.mockRejectedValueOnce(new Error('boom'));
  expect(await locationService.currentFix()).toBeNull();
  locationModule.getLastKnownPositionAsync.mockRejectedValueOnce(new Error('boom'));
  locationControl.setCurrent(FIX);
  expect(await locationService.currentFix()).toEqual({ lat: 10.29361, lng: 123.90245, accuracyM: 12.3 });
  expect(toReportLocation(null)).toBeNull();
  const coarse = { coords: { latitude: 1, longitude: 2, accuracy: 6000 } } as Parameters<typeof toReportLocation>[0];
  expect(toReportLocation(coarse)).toBeNull();
  const bad = { coords: { latitude: 99, longitude: 2, accuracy: 5 } } as Parameters<typeof toReportLocation>[0];
  expect(toReportLocation(bad)).toBeNull();
});

it('never logs coordinates', async () => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
  locationControl.setLastKnown(FIX);
  await locationService.currentFix();
  locationModule.getForegroundPermissionsAsync.mockRejectedValueOnce(new Error('boom'));
  await locationService.currentFix();
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

// Fix cycle 1, defect 7 (plan D9): while permission is undetermined, a short in-app reason comes
// before the system prompt; nothing is shown once permission is granted or denied.
describe('in-app reason before the system prompt', () => {
  const continueAlert = () =>
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === REPORT_LOCATION_RATIONALE.continue)?.onPress?.();
    });

  it('undetermined: the reason is shown first, then the system prompt', async () => {
    const alert = continueAlert();
    locationControl.setPermission({ status: 'undetermined' });
    locationControl.setLastKnown(FIX);
    expect(await locationService.currentFix()).toEqual({ lat: 10.29361, lng: 123.90245, accuracyM: 12.3 });
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons, options] = alert.mock.calls[0];
    expect(title).toBe('Add where this report was made');
    expect(message).toMatch(/optional/i);
    expect(buttons?.map((b) => b.text)).toEqual(['Continue']);
    expect(options).toMatchObject({ cancelable: false });
    expect(alert.mock.invocationCallOrder[0]).toBeLessThan(locationModule.requestForegroundPermissionsAsync.mock.invocationCallOrder[0]);
  });

  it.each(['granted', 'denied'] as const)('%s: no reason is shown', async (status) => {
    const alert = continueAlert();
    locationControl.setPermission({ status });
    await locationService.currentFix();
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('scanFix (off-site-vending-report AC4)', () => {
  const Location = jest.requireMock('expo-location') as Record<string, jest.Mock>;
  const { locationService } = jest.requireActual('@/services/location') as typeof import('@/services/location');

  it('denied: no location and no prompt', async () => {
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
    await expect(locationService.scanFix(50)).resolves.toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('gives up after the timeout and never throws', async () => {
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
    Location.getLastKnownPositionAsync.mockResolvedValueOnce(null);
    Location.getCurrentPositionAsync.mockImplementationOnce(() => new Promise(() => undefined));
    await expect(locationService.scanFix(20)).resolves.toBeNull();
    Location.getForegroundPermissionsAsync.mockRejectedValueOnce(new Error('boom'));
    await expect(locationService.scanFix(20)).resolves.toBeNull();
  });
});

describe('warmScanFix (off-site-vending-report)', () => {
  const Location = jest.requireMock('expo-location') as Record<string, jest.Mock>;
  const actual = jest.requireActual('@/services/location') as typeof import('@/services/location');

  it('a position seen while the scanner is open is used at scan time, without waiting', async () => {
    actual.resetWarmScanFix();
    Location.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted', canAskAgain: true });
    Location.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: { latitude: 10.29791, longitude: 123.90123, accuracy: 25 }, timestamp: Date.now() });
    const stop = actual.locationService.warmScanFix();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    Location.getCurrentPositionAsync.mockImplementationOnce(() => new Promise(() => undefined));
    await expect(actual.locationService.scanFix(20)).resolves.toEqual({ lat: 10.29791, lng: 123.90123, accuracyM: 25 });
    stop();
    actual.resetWarmScanFix();
  });

  it('never asks for permission', async () => {
    Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true });
    const stop = actual.locationService.warmScanFix();
    await new Promise((r) => setTimeout(r, 0));
    stop();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});
