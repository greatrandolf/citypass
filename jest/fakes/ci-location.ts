/**
 * TEST-ONLY in-memory CiLocationService (ci-location-verification). Follows the backend rules: the
 * fake QR signature is required, revoked → vendor-deactivated, mismatch → qr-superseded, unknown →
 * vendor-not-found, and a save whose `expectedLocation` is not the stored pin → location-changed.
 */
import {
  CiLocationError,
  type CiLocation,
  type CiLocationService,
  type CiPoint,
  type CiSaveInput,
  type CiVerification,
} from '@/services/ci-location';
import { unverifiedVendorId } from '@/utils/qr-payload';

import { FAKE_QR_SIGNATURE, FAKE_VENDORS, TEST_CI } from './data';

export type FakePin = { location: CiPoint; source: 'on-site' | 'portal'; verification: CiVerification | null };

export type FakeCiLocationService = CiLocationService & {
  /** Sets (or clears, with null) a vendor's stored pin. */
  __setPin(vendorId: string, pin: FakePin | null): void;
  __pin(vendorId: string): FakePin | null;
  /** The next lookup/save rejects with `error`. */
  __failNext(error: Error): void;
  /** Calls stay pending until `release()` is called. */
  __hold(): { release: () => void };
  /** The name recorded as the verifier (default: the test inspector). */
  __setVerifierName(name: string): void;
  __reset(): void;
  readonly __calls: { lookup: string[]; save: CiSaveInput[] };
};

const fmt = (p: CiPoint) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
const R = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;
function distance(a: CiPoint, b: CiPoint): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function createFakeCiLocationService(): FakeCiLocationService {
  const pins = new Map<string, FakePin>();
  const calls: FakeCiLocationService['__calls'] = { lookup: [], save: [] };
  let pendingFailure: Error | null = null;
  let gate: Promise<void> | null = null;
  // The signed-in CI Location account (ci-location-role: the CI tab needs `ciLocation`).
  let verifierName = TEST_CI.name;

  async function enter(): Promise<void> {
    if (gate) await gate;
    if (pendingFailure) {
      const error = pendingFailure;
      pendingFailure = null;
      throw error;
    }
  }

  function resolve(token: string): CiLocation {
    if (!token.endsWith(`.${FAKE_QR_SIGNATURE}`)) throw new CiLocationError('qr-invalid');
    const id = unverifiedVendorId(token);
    const vendor = FAKE_VENDORS.find((v) => v.id === id);
    if (!vendor) throw new CiLocationError('vendor-not-found');
    if (vendor.qrStatus === 'revoked') throw new CiLocationError('vendor-deactivated');
    if (vendor.qrStatus === 'mismatch') throw new CiLocationError('qr-superseded');
    const pin = pins.get(vendor.id) ?? null;
    return {
      vendor: {
        id: vendor.id,
        fullName: vendor.fullName,
        associationName: vendor.associationName,
        businessType: vendor.businessType,
        expiryDate: vendor.expiryDate,
        photoPath: vendor.photoPath,
      },
      passStatus: vendor.qrStatus === 'expired' ? 'expired' : 'valid',
      location: pin ? { ...pin.location } : null,
      source: pin ? pin.source : null,
      verification: pin?.verification ? { ...pin.verification } : null,
    };
  }

  return {
    __calls: calls,
    __setPin(vendorId, pin) {
      if (pin) pins.set(vendorId, pin);
      else pins.delete(vendorId);
    },
    __pin(vendorId) {
      return pins.get(vendorId) ?? null;
    },
    __failNext(error) {
      pendingFailure = error;
    },
    __hold() {
      let release: () => void = () => undefined;
      gate = new Promise<void>((r) => {
        release = () => {
          gate = null;
          r();
        };
      });
      return { release };
    },
    __setVerifierName(name) {
      verifierName = name;
    },
    __reset() {
      pins.clear();
      calls.lookup.length = 0;
      calls.save.length = 0;
      pendingFailure = null;
      gate = null;
      verifierName = TEST_CI.name;
    },

    async lookup(token) {
      calls.lookup.push(token);
      await enter();
      return resolve(token);
    },

    async save(input) {
      calls.save.push({ ...input });
      await enter();
      const current = resolve(input.token);
      if (!(input.accuracyM > 0 && input.accuracyM <= 50)) throw new CiLocationError('accuracy-too-low');
      const stored = current.location ? fmt(current.location) : null;
      if (stored !== input.expectedLocation) throw new CiLocationError('location-changed');
      const location = { lat: Math.round(input.lat * 1e6) / 1e6, lng: Math.round(input.lng * 1e6) / 1e6 };
      const verification = { byName: verifierName, at: new Date().toISOString(), accuracyM: input.accuracyM };
      pins.set(current.vendor.id, { location, source: 'on-site', verification });
      return {
        ...current,
        location,
        source: 'on-site',
        verification,
        previousLocation: current.location,
        movedM: current.location ? Math.round(distance(current.location, location)) : null,
      };
    },
  };
}
