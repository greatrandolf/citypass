/** ci-location-verification: the CI Location callables and their error mapping. Synthetic data only. */
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { CiLocationError } from '@/services/ci-location';
import { createFirebaseCiLocationService, toCiLocationError } from '@/services/ci-location.firebase';
import type { CallFn } from '@/services/firebase/callables';

const VENDOR = {
  id: 'CEB-VND-2026-0418',
  fullName: 'Testa Vendora',
  associationName: 'TEST VENDORS ASSOCIATION',
  businessType: 'DRY GOODS',
  expiryDate: '2027-11-24',
  photoPath: null,
};
const DTO = {
  vendor: VENDOR,
  passStatus: 'valid' as const,
  location: { lat: 10.2934, lng: 123.9012 },
  source: 'on-site' as const,
  verification: { byName: 'Ana Cruz', at: '2026-12-14T02:00:00.000Z', accuracyM: 12 },
};

function setup(impl: (name: string, data: unknown) => unknown, prepare?: () => Promise<{ base64: string }>) {
  const call = jest.fn(async (name: string, data: unknown) => impl(name, data)) as unknown as CallFn & jest.Mock;
  const cleanup = jest.fn();
  const prepareReportJpeg = jest.fn(async () => ({ ...(await (prepare ?? (async () => ({ base64: '/9j/AAAA' })))()), cleanup }));
  return { call, cleanup, prepareReportJpeg, service: createFirebaseCiLocationService({ call, prepareReportJpeg }) };
}

const fail = (code: string, reason?: string) => Object.assign(new Error('x'), { code: `functions/${code}`, details: reason ? { reason } : undefined });

describe('createFirebaseCiLocationService', () => {
  it('lookup calls getVendorLocation with the token and maps the result', async () => {
    const { call, service } = setup(() => DTO);
    await expect(service.lookup('CP1.a.b')).resolves.toEqual(DTO);
    expect(call).toHaveBeenCalledWith('getVendorLocation', { token: 'CP1.a.b' });
  });

  it('save shrinks the photo and sends the fix (6 decimals), the photo and the expected pin; cleans up', async () => {
    const { call, cleanup, prepareReportJpeg, service } = setup(() => ({ ...DTO, previousLocation: null, movedM: null }));
    const result = await service.save({
      token: 'CP1.a.b',
      lat: 10.29340049,
      lng: 123.90120001,
      accuracyM: 12,
      photoUri: 'file:///cache/p.jpg',
      expectedLocation: null,
    });
    expect(prepareReportJpeg).toHaveBeenCalledWith('file:///cache/p.jpg');
    expect(call).toHaveBeenCalledWith('setVerifiedLocation', {
      token: 'CP1.a.b',
      lat: 10.2934,
      lng: 123.9012,
      accuracyM: 12,
      storePhoto: { contentType: 'image/jpeg', data: '/9j/AAAA' },
      expectedLocation: null,
    });
    expect(result).toMatchObject({ source: 'on-site', previousLocation: null, movedM: null });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('a photo that cannot be prepared is photo-rejected and nothing is sent', async () => {
    const { call, service } = setup(
      () => DTO,
      async () => {
        throw new Error('no module');
      },
    );
    await expect(
      service.save({ token: 't', lat: 10, lng: 123, accuracyM: 5, photoUri: 'file:///p.jpg', expectedLocation: null }),
    ).rejects.toMatchObject({ code: 'photo-rejected' });
    expect(call).not.toHaveBeenCalled();
  });

  it('a failed save still cleans up and maps the error', async () => {
    const { cleanup, service } = setup(() => {
      throw fail('failed-precondition', 'location-changed');
    });
    await expect(
      service.save({ token: 't', lat: 10, lng: 123, accuracyM: 5, photoUri: 'file:///p.jpg', expectedLocation: '10.000000,123.000000' }),
    ).rejects.toMatchObject({ code: 'location-changed' });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});

describe('toCiLocationError', () => {
  it.each([
    [fail('unauthenticated'), 'not-authorized'],
    [fail('permission-denied'), 'not-authorized'],
    [fail('invalid-argument', 'qr-invalid'), 'qr-invalid'],
    [fail('not-found', 'vendor-not-found'), 'vendor-not-found'],
    [fail('not-found'), 'vendor-not-found'],
    [fail('failed-precondition', 'vendor-deactivated'), 'vendor-deactivated'],
    [fail('failed-precondition', 'qr-superseded'), 'qr-superseded'],
    [fail('invalid-argument', 'accuracy-too-low'), 'accuracy-too-low'],
    [fail('invalid-argument', 'location-invalid'), 'location-invalid'],
    [fail('failed-precondition', 'store-photo-invalid'), 'photo-rejected'],
    [fail('invalid-argument', 'store-photo-invalid'), 'photo-rejected'],
    [fail('failed-precondition', 'location-changed'), 'location-changed'],
    [fail('deadline-exceeded'), 'network'],
    [Object.assign(new Error('x'), { code: 'auth/network-request-failed' }), 'network'],
    [new TypeError('Network request failed'), 'network'],
  ])('%o → %s', (error, code) => {
    expect(toCiLocationError(error).code).toBe(code);
  });

  it('keeps a CiLocationError as is', () => {
    const e = new CiLocationError('qr-superseded');
    expect(toCiLocationError(e)).toBe(e);
  });
});

/**
 * Real firebase/functions errors (the SDK, not hand-built shapes): `fetch` is replaced, and the
 * functions instance points at an unused localhost emulator port, so nothing leaves the machine.
 */
describe('toCiLocationError with the real callable SDK', () => {
  const realFetch = global.fetch;
  let app: FirebaseApp;
  beforeAll(() => {
    app = initializeApp({ projectId: 'demo-ci-location', apiKey: 'demo', appId: 'demo' }, 'ci-location-errors');
  });
  afterAll(async () => {
    global.fetch = realFetch;
    await deleteApp(app);
  });

  async function sdkError(fetchImpl: () => Promise<Response>): Promise<unknown> {
    const functions = getFunctions(app, 'asia-southeast1');
    connectFunctionsEmulator(functions, '127.0.0.1', 9);
    global.fetch = jest.fn(fetchImpl) as unknown as typeof fetch;
    try {
      await httpsCallable(functions, 'setVerifiedLocation')({});
    } catch (error) {
      return error;
    } finally {
      global.fetch = realFetch;
    }
    throw new Error('The call did not fail');
  }
  const serverError = (status: number, body: object) => async () => new Response(JSON.stringify({ error: body }), { status });

  it('offline (fetch rejects: the SDK reports internal with HTTP 0) → network, "No connection…"', async () => {
    const error = toCiLocationError(
      await sdkError(async () => {
        throw new TypeError('Network request failed');
      }),
    );
    expect(error.code).toBe('network');
    expect(error.message).toBe('No connection. CI Location needs the internet — connect and try again.');
  });

  it.each([
    ['the server\'s own photo-write "unavailable" (503)', serverError(503, { status: 'UNAVAILABLE', message: 'Could not save the photo.' })],
    ['an unhandled server error, "internal" (500)', serverError(500, { status: 'INTERNAL', message: 'INTERNAL' })],
    ['"resource-exhausted" (429)', serverError(429, { status: 'RESOURCE_EXHAUSTED', message: 'Quota' })],
  ])('%s → server, the generic message', async (_label, fetchImpl) => {
    const error = toCiLocationError(await sdkError(fetchImpl));
    expect(error.code).toBe('server');
    expect(error.message).toBe('Could not save the location. Try again.');
  });
});
