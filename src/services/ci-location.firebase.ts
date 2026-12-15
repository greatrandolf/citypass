/**
 * Firebase implementation of `CiLocationService`: the `getVendorLocation` and `setVerifiedLocation`
 * callables. The storefront photo is shrunk on the phone and sent as base64 in the call (the app
 * never writes to Storage). The SDK access is injected so this is unit tested without Firebase.
 */
import {
  CiLocationError,
  type CiLocation,
  type CiLocationErrorCode,
  type CiLocationService,
  type CiSaveResult,
} from '@/services/ci-location';
import type { CallFn } from '@/services/firebase/callables';
import type { CiLocationDto, SetVerifiedLocationDto } from '@/services/firebase/dto';
import { detailsReason, functionsCode } from '@/services/firebase/errors';
import type { PreparedReportJpeg } from '@/services/firebase/report-jpeg';

export type CiLocationBackend = {
  call: CallFn;
  /** Resizes the photo at a local URI to a JPEG (base64), with a temp-file cleanup. */
  prepareReportJpeg(uri: string): Promise<PreparedReportJpeg>;
};

/** Server `details.reason` → app error code. */
const REASONS: Record<string, CiLocationErrorCode> = {
  'qr-invalid': 'qr-invalid',
  'vendor-not-found': 'vendor-not-found',
  'vendor-deactivated': 'vendor-deactivated',
  'qr-superseded': 'qr-superseded',
  'accuracy-too-low': 'accuracy-too-low',
  'location-invalid': 'location-invalid',
  'store-photo-invalid': 'photo-rejected',
  'location-changed': 'location-changed',
};

/**
 * The call never got an answer: offline, DNS, a client timeout, or a token refresh that could not
 * reach Auth. firebase 13's callable SDK reports a failed `fetch` as `internal` with HTTP status 0
 * ("internal [0]"); any answer from the server carries its real status ("INTERNAL [500]", "… [503]").
 */
function isNetworkFailure(error: unknown, code: string | null): boolean {
  if (code === null) return true; // Not a Firebase error (e.g. a TypeError from fetch).
  if (code === 'deadline-exceeded' || code === 'auth/network-request-failed') return true;
  return code === 'internal' && error instanceof Error && error.message.endsWith('[0]');
}

/**
 * Maps a callable failure. No answer from the server is `network` ("No connection…"); any other
 * unrecognized error the server returned (`internal`, its own `unavailable`, `resource-exhausted`) is
 * `server` (a generic retry message).
 */
export function toCiLocationError(error: unknown): CiLocationError {
  if (error instanceof CiLocationError) return error;
  const code = functionsCode(error);
  if (code === 'unauthenticated' || code === 'permission-denied') return new CiLocationError('not-authorized');
  const reason = REASONS[detailsReason(error) ?? ''];
  if (reason && (code === 'invalid-argument' || code === 'failed-precondition' || code === 'not-found')) {
    return new CiLocationError(reason);
  }
  if (code === 'not-found') return new CiLocationError('vendor-not-found');
  return new CiLocationError(isNetworkFailure(error, code) ? 'network' : 'server');
}

function toLocation(dto: CiLocationDto): CiLocation {
  return {
    vendor: {
      id: dto.vendor.id,
      fullName: dto.vendor.fullName,
      associationName: dto.vendor.associationName,
      businessType: dto.vendor.businessType,
      expiryDate: dto.vendor.expiryDate,
      photoPath: dto.vendor.photoPath ?? null,
    },
    passStatus: dto.passStatus,
    location: dto.location ? { lat: dto.location.lat, lng: dto.location.lng } : null,
    source: dto.source,
    verification: dto.verification ? { byName: dto.verification.byName, at: dto.verification.at, accuracyM: dto.verification.accuracyM } : null,
  };
}

function toSaveResult(dto: SetVerifiedLocationDto): CiSaveResult {
  return { ...toLocation(dto), previousLocation: dto.previousLocation ?? null, movedM: dto.movedM ?? null };
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

export function createFirebaseCiLocationService({ call, prepareReportJpeg }: CiLocationBackend): CiLocationService {
  return {
    async lookup(token) {
      try {
        return toLocation(await call('getVendorLocation', { token }));
      } catch (error) {
        throw toCiLocationError(error);
      }
    },

    async save(input) {
      let prepared: PreparedReportJpeg;
      try {
        prepared = await prepareReportJpeg(input.photoUri);
      } catch {
        // No resize module in this build, or the file is unreadable: retaking is the way out.
        throw new CiLocationError('photo-rejected');
      }
      try {
        const res = await call('setVerifiedLocation', {
          token: input.token,
          lat: round6(input.lat),
          lng: round6(input.lng),
          accuracyM: input.accuracyM,
          storePhoto: { contentType: 'image/jpeg', data: prepared.base64 },
          expectedLocation: input.expectedLocation,
        });
        return toSaveResult(res);
      } catch (error) {
        throw toCiLocationError(error);
      } finally {
        prepared.cleanup();
      }
    },
  };
}
