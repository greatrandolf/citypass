/**
 * Street Sweepers service contract (sweeper-mobile-check-in). Screens and hooks use it through
 * `@/services`. The implementation is `sweepers.firebase.ts` (Firestore reads of the four readable
 * sweeper collections, plus the `submitRouteCheckIn` callable); Jest swaps in an in-memory fake.
 * The app never reads the server-only check-in collection.
 */

export type LatLng = { lat: number; lng: number };

export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type District = { id: string; name: string };

/** The route's latest valid check-in (no coordinates, no photo). ISO timestamps. */
export type LastCheckIn = {
  checkInId: string;
  assignmentId: string;
  /** Manila date `YYYY-MM-DD` of the occurrence it counted for. */
  occurrenceDate: string;
  at: string;
  /** 1–5, or null (sent without a rating, or written before ratings existed). */
  rating: number | null;
};

export type SweeperRoute = {
  id: string;
  districtId: string;
  /** 1–99, unique within the district. */
  number: number;
  label: string;
  street: string;
  polygon: LatLng[];
  lastCheckIn: LastCheckIn | null;
};

export type Assignment = {
  id: string;
  cleanerId: string;
  routeId: string;
  daysOfWeek: IsoWeekday[];
  /** Minutes after Manila midnight: 0–1439. */
  startMinute: number;
  /** 1–1440 (1440 = 24:00), always after `startMinute`. */
  endMinute: number;
  /** Manila date `YYYY-MM-DD`. */
  startDate: string;
  /** Inclusive; null = open-ended. */
  endDate: string | null;
  status: 'active' | 'ended';
};

export type Cleaner = { id: string; fullName: string };

export type Rating = 1 | 2 | 3 | 4 | 5;

export type CheckInRequest = {
  /** UUID v4, generated once per capture and reused on every retry. */
  clientRequestId: string;
  routeId: string;
  location: { lat: number; lng: number; accuracyM: number };
  /** The resized JPEG, standard padded base64. */
  photoBase64: string;
  /** Device ISO time of the capture (informational; the server clock decides). */
  capturedAt: string;
  rating: Rating;
};

export type CheckInAccepted = {
  checkInId: string;
  routeId: string;
  assignmentId: string;
  cleanerId: string;
  /** The shift occurrence it counted for: Manila date and ISO start / end. */
  occurrence: { date: string; start: string; end: string };
  /** Server time (ISO). */
  receivedAt: string;
  /** True when the server had already stored this `clientRequestId`. */
  duplicate: boolean;
  /** The stored rating (a duplicate returns the stored value). */
  rating: number | null;
};

export type CheckInErrorReason =
  | 'outside-route'
  | 'low-accuracy'
  | 'no-active-shift'
  | 'photo-invalid'
  | 'route-not-found'
  | 'not-owner'
  | 'not-authorized'
  | 'invalid-request'
  | 'network';

export class CheckInError extends Error {
  readonly reason: CheckInErrorReason;

  constructor(reason: CheckInErrorReason, message: string = reason) {
    super(message);
    this.name = 'CheckInError';
    this.reason = reason;
  }
}

export interface SweeperService {
  /** Every district, sorted by name. */
  listDistricts(): Promise<District[]>;
  /** The district's routes, sorted by number. */
  listRoutes(districtId: string): Promise<SweeperRoute[]>;
  /** Every assignment with `status == 'active'`. */
  listActiveAssignments(): Promise<Assignment[]>;
  /** Only the requested cleaners (unknown IDs are skipped). */
  getCleaners(ids: readonly string[]): Promise<Cleaner[]>;
  /** Resizes the photo at a local URI to the check-in JPEG and returns its base64. The URI is left untouched. */
  prepareJpeg(photoUri: string): Promise<string>;
  /** Sends one check-in. Rejects with `CheckInError`. */
  submitCheckIn(req: CheckInRequest): Promise<CheckInAccepted>;
}
