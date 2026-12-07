/**
 * Firebase implementation of `SweeperService`: Firestore reads (via the injected `SweeperBackend`),
 * the `submitRouteCheckIn` callable and the photo resize, all injected so this is unit tested
 * without Firebase (the same pattern as `scans.firebase.ts`).
 */
import type { CallFn } from '@/services/firebase/callables';
import { detailsReason, functionsCode } from '@/services/firebase/errors';
import type { PreparedReportJpeg } from '@/services/firebase/report-jpeg';
import { CLEANER_CHUNK, type SweeperBackend } from '@/services/firebase/sweeper-backend';
import { CheckInError, type CheckInRequest, type SweeperService } from '@/services/sweepers';

export type SweeperServiceDeps = {
  backend: SweeperBackend;
  call: CallFn;
  /** `prepareReportJpeg`: long edge 1600 px, JPEG q 0.7, at most 2 MB, re-encoded (no EXIF). */
  prepareJpeg(uri: string): Promise<PreparedReportJpeg>;
};

const PRECONDITION_REASONS = new Set(['outside-route', 'low-accuracy', 'no-active-shift', 'photo-invalid']);

/** Maps a callable failure to a `CheckInError` (plan "Error → message map"). */
export function toCheckInError(error: unknown): CheckInError {
  if (error instanceof CheckInError) return error;
  const code = functionsCode(error);
  const reason = detailsReason(error);
  switch (code) {
    case 'failed-precondition':
      // An unknown precondition reason is not something a retry or a new fix can solve.
      return new CheckInError(reason && PRECONDITION_REASONS.has(reason) ? (reason as CheckInError['reason']) : 'invalid-request');
    case 'not-found':
      return new CheckInError('route-not-found');
    case 'permission-denied':
      return new CheckInError(reason === 'not-owner' ? 'not-owner' : 'not-authorized');
    case 'unauthenticated':
      return new CheckInError('not-authorized');
    case 'invalid-argument':
      return new CheckInError('invalid-request');
    default:
      // unavailable, internal, deadline-exceeded, resource-exhausted, network and unknown: retry later.
      return new CheckInError('network');
  }
}

/** The callable request body for a check-in (the v2 mobile contract plus `rating`). */
export function toWireCheckIn(req: CheckInRequest) {
  return {
    clientRequestId: req.clientRequestId,
    routeId: req.routeId,
    location: { lat: req.location.lat, lng: req.location.lng, accuracyM: req.location.accuracyM },
    photo: { contentType: 'image/jpeg' as const, data: req.photoBase64 },
    capturedAt: req.capturedAt,
    rating: req.rating,
  };
}

export function createFirebaseSweeperService({ backend, call, prepareJpeg }: SweeperServiceDeps): SweeperService {
  return {
    async listDistricts() {
      return (await backend.districts()).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    },
    async listRoutes(districtId) {
      return (await backend.routes(districtId)).sort((a, b) => a.number - b.number);
    },
    listActiveAssignments() {
      return backend.activeAssignments();
    },
    async getCleaners(ids) {
      const unique = [...new Set(ids)].filter((id) => id.length > 0);
      const chunks: string[][] = [];
      for (let i = 0; i < unique.length; i += CLEANER_CHUNK) chunks.push(unique.slice(i, i + CLEANER_CHUNK));
      const results = await Promise.all(chunks.map((chunk) => backend.cleanersChunk(chunk)));
      return results.flat();
    },
    async prepareJpeg(photoUri) {
      const prepared = await prepareJpeg(photoUri);
      prepared.cleanup();
      return prepared.base64;
    },
    async submitCheckIn(req) {
      try {
        const res = await call('submitRouteCheckIn', toWireCheckIn(req));
        return { ...res, rating: res.rating ?? null };
      } catch (error) {
        throw toCheckInError(error);
      }
    },
  };
}
