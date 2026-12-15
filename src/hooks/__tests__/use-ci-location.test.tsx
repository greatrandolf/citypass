/** ci-location-verification: the CI Location flow hook over the in-memory fake. Synthetic data only. */
import { act, render, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { CI_SAVED_MESSAGES, useCiLocation, type CiLocationFlow } from '@/hooks/use-ci-location';
import { authService, CI_LOCATION_ERROR_MESSAGES, CiLocationError, ciLocationService } from '@/services';

import { fakeQr, FAKE_VENDORS, TEST_CI, type FakeAuthService, type FakeCiLocationService } from '../../../jest/fakes';
import { AppProviders } from '../../../jest/providers';

const fakeAuth = authService as FakeAuthService;
const fakeCi = ciLocationService as FakeCiLocationService;
const VALID = FAKE_VENDORS[0];
const EXPIRED = FAKE_VENDORS[1];
const PHOTO = 'file:///cache/Camera/store.jpg';
const FIX = { lat: 10.2934, lng: 123.9012, accuracyM: 12 };

const api = (): CiLocationFlow => {
  if (!probe.api) throw new Error('Probe not mounted');
  return probe.api;
};

/** What the probe saw on its last render (set after render, not during it). */
const probe: { api?: CiLocationFlow; notice: string | null } = { notice: null };
function Probe() {
  const flow = useCiLocation();
  const { notice } = useAuth();
  useEffect(() => {
    probe.api = flow;
    probe.notice = notice;
  });
  return null;
}

async function mount() {
  const r = await render(
    <AppProviders>
      <Probe />
    </AppProviders>,
  );
  await waitFor(() => expect(probe.api).toBeDefined());
  return r;
}

beforeEach(() => {
  fakeAuth.__reset();
  fakeCi.__reset();
  fakeAuth.__signInAs(TEST_CI);
  probe.api = undefined;
  probe.notice = null;
});

it('looks up a vendor without a pin, then saves it (Location saved)', async () => {
  await mount();
  await act(() => api().lookup(fakeQr(VALID.id)));
  expect(api().flow).toMatchObject({ kind: 'vendor', data: { vendor: { id: VALID.id }, location: null, source: null } });
  let ok = false;
  await act(async () => {
    ok = await api().save(FIX, PHOTO);
  });
  expect(ok).toBe(true);
  expect(fakeCi.__calls.save).toEqual([{ token: fakeQr(VALID.id), ...FIX, photoUri: PHOTO, expectedLocation: null }]);
  expect(api().saved).toBe(CI_SAVED_MESSAGES.saved);
  expect(api().flow).toMatchObject({ kind: 'vendor', data: { source: 'on-site', verification: { byName: TEST_CI.name } } });
});

it('an existing pin is sent as expectedLocation and gives "Location updated"; an expired vendor is accepted', async () => {
  fakeCi.__setPin(EXPIRED.id, { location: { lat: 10.2934, lng: 123.9012 }, source: 'portal', verification: null });
  await mount();
  await act(() => api().lookup(fakeQr(EXPIRED.id)));
  expect(api().flow).toMatchObject({ kind: 'vendor', data: { passStatus: 'expired', source: 'portal' } });
  await act(async () => {
    await api().save({ lat: 10.297177, lng: 123.9012, accuracyM: 8 }, PHOTO);
  });
  expect(fakeCi.__calls.save[0].expectedLocation).toBe('10.293400,123.901200');
  expect(api().saved).toBe(CI_SAVED_MESSAGES.updated);
});

it.each([
  [FAKE_VENDORS[2].id, CI_LOCATION_ERROR_MESSAGES['vendor-deactivated']],
  [FAKE_VENDORS[3].id, CI_LOCATION_ERROR_MESSAGES['qr-superseded']],
  ['CEB-VND-2026-9999', CI_LOCATION_ERROR_MESSAGES['vendor-not-found']],
])('a refused lookup (%s) shows its message; reset goes back to scanning', async (id, message) => {
  await mount();
  await act(() => api().lookup(fakeQr(id)));
  expect(api().flow).toEqual({ kind: 'refused', token: fakeQr(id), message });
  await act(async () => api().reset());
  expect(api().flow).toEqual({ kind: 'scan' });
});

it('a network failure keeps the vendor, shows the no-connection message, and a retry succeeds (AC20)', async () => {
  await mount();
  await act(() => api().lookup(fakeQr(VALID.id)));
  fakeCi.__failNext(new CiLocationError('network'));
  await act(async () => {
    await api().save(FIX, PHOTO);
  });
  expect(api().error).toBe('No connection. CI Location needs the internet — connect and try again.');
  expect(api().flow.kind).toBe('vendor');
  await act(async () => {
    await api().save(FIX, PHOTO);
  });
  expect(api().error).toBeNull();
  expect(fakeCi.__calls.save).toHaveLength(2);
});

it('accuracy-too-low shows the waiting message with the fix accuracy', async () => {
  await mount();
  await act(() => api().lookup(fakeQr(VALID.id)));
  fakeCi.__failNext(new CiLocationError('accuracy-too-low'));
  await act(async () => {
    await api().save({ ...FIX, accuracyM: 63.2 }, PHOTO);
  });
  expect(api().error).toBe('Waiting for a better GPS fix (±64 m)');
});

it('location-changed reloads the vendor and shows the new pin (AC21)', async () => {
  await mount();
  await act(() => api().lookup(fakeQr(VALID.id)));
  // Someone set a pin meanwhile.
  fakeCi.__setPin(VALID.id, { location: { lat: 10.3, lng: 123.9 }, source: 'portal', verification: null });
  await act(async () => {
    await api().save(FIX, PHOTO);
  });
  expect(api().error).toBe(CI_LOCATION_ERROR_MESSAGES['location-changed']);
  expect(api().flow).toMatchObject({ kind: 'vendor', data: { location: { lat: 10.3, lng: 123.9 }, source: 'portal' } });
  expect(fakeCi.__calls.lookup).toHaveLength(2);
});

it('not-authorized signs out with the not-authorized message (AC22)', async () => {
  await mount();
  fakeCi.__failNext(new CiLocationError('not-authorized'));
  await act(() => api().lookup(fakeQr(VALID.id)));
  await waitFor(() => expect(probe.notice).toBe('This account is not authorized for the CityPass scanner.'));
});

it('one call at a time (AC23) and nothing after unmount (AC20)', async () => {
  const r = await mount();
  await act(() => api().lookup(fakeQr(VALID.id)));
  const hold = fakeCi.__hold();
  let first: Promise<boolean> = Promise.resolve(false);
  let second = true;
  await act(async () => {
    first = api().save(FIX, PHOTO);
    second = await api().save(FIX, PHOTO);
  });
  expect(second).toBe(false);
  expect(api().saving).toBe(true);
  await act(async () => {
    hold.release();
    await first;
  });
  expect(fakeCi.__calls.save).toHaveLength(1);

  const saveAfter = api().save;
  await act(async () => {
    await r.unmount();
  });
  await expect(saveAfter(FIX, PHOTO)).resolves.toBe(false);
  expect(fakeCi.__calls.save).toHaveLength(1);
});
