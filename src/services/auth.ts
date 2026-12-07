/**
 * Auth service contract. Screens and hooks use this through `@/services`. The implementation is
 * `auth.firebase.ts` (Firebase Authentication); Jest swaps in an in-memory fake from `jest/fakes/`.
 */

/**
 * Staff roles: boolean custom claims with the same key, mirrored in `officers/{uid}.roles`. The app
 * has two modules: Vendor Management (the Scanner) for `inspector` and `officer` (same rule as the
 * `verifyPass` callable), and Street Sweepers (route check-ins) for `streetSweeper` (same rule as
 * `submitRouteCheckIn`). A user with both gets a drawer to switch; CCTO and admin-only users sign in
 * to the "No modules available yet" home.
 * Amendment A: a Super Admin (`superAdmin`) always holds every role claim (the backend expands it),
 * so it gets both modules with no routing change; `superAdmin` alone grants nothing.
 */
export type AccountRole = 'officer' | 'inspector' | 'streetSweeper' | 'ccto' | 'admin' | 'superAdmin';

export const ACCOUNT_ROLES: readonly AccountRole[] = ['inspector', 'officer', 'streetSweeper', 'ccto', 'admin', 'superAdmin'];

/** Roles that may use the Scanner tabs. */
export const SCANNER_ROLES: readonly AccountRole[] = ['inspector', 'officer'];

export function hasRole(roles: readonly AccountRole[] | null | undefined, role: AccountRole): boolean {
  return !!roles?.includes(role);
}

export function canScan(roles: readonly AccountRole[] | null | undefined): boolean {
  return SCANNER_ROLES.some((r) => hasRole(roles, r));
}

/** Roles that may use the Street Sweepers module (sweeper-mobile-check-in M2). */
export const SWEEPER_ROLES: readonly AccountRole[] = ['streetSweeper'];

export function canSweep(roles: readonly AccountRole[] | null | undefined): boolean {
  return SWEEPER_ROLES.some((r) => hasRole(roles, r));
}

/** Whether the user has at least one module (else the "No modules available yet" home). */
export function hasAnyModule(roles: readonly AccountRole[] | null | undefined): boolean {
  return canScan(roles) || canSweep(roles);
}

export type LandingPath = '/' | '/sweepers' | '/home';

/** Where a signed-in user lands: the Scanner first, else the route list, else the home. */
export function landingPath(roles: readonly AccountRole[] | null | undefined): LandingPath {
  if (canScan(roles)) return '/';
  if (canSweep(roles)) return '/sweepers';
  return '/home';
}

export type StaffUser = {
  /** Firebase Auth uid. */
  id: string;
  /** Auth display name, else the email's local part. */
  name: string;
  email: string;
  /** At least one; from the ID token's custom claims. */
  roles: AccountRole[];
};

export type Session = {
  user: StaffUser;
  /** ISO timestamp. */
  issuedAt: string;
};

export type AuthErrorCode = 'invalid-credentials' | 'too-many-requests' | 'not-authorized' | 'network' | 'unknown';

export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  'invalid-credentials': 'Incorrect email or password.',
  'too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'not-authorized': 'This account is not authorized for the CityPass scanner.',
  network: 'Could not reach the server. Check your connection and try again.',
  unknown: 'Something went wrong while signing in. Please try again.',
};

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string = AUTH_ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export type SessionListener = (session: Session | null) => void;

export interface AuthService {
  /** Email (trimmed; case-insensitive) and password. Rejects with `AuthError`. */
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  /**
   * Resolves with the persisted session, or null when signed out. Rejects with
   * `AuthError('not-authorized')` (after signing out) when the account has no staff role claim.
   */
  restoreSession(): Promise<Session | null>;
  /**
   * Notifies about session changes that did not come from this app's `signIn`/`signOut` calls, e.g.
   * token expiry or a sign-out in another browser tab. Returns an unsubscribe function.
   */
  onSessionChange(listener: SessionListener): () => void;
  /**
   * Enrolls this phone with a scanned activation token and a new PIN (the server stores only a
   * hash of the PIN), saves the device credential, then signs in. Rejects with `PinAuthError`.
   */
  activateWithPin(token: string, pin: string): Promise<Session>;
  /** Daily sign-in with the PIN on an enrolled phone. Rejects with `PinAuthError`. */
  signInWithPin(pin: string): Promise<Session>;
  /** Whether this device can keep a PIN credential (false on web). */
  isPinSupported(): Promise<boolean>;
  /** The account enrolled on this phone, or null (none, or no secure storage, e.g. web). */
  enrolledAccount(): Promise<EnrolledAccount | null>;
  /** Removes this phone's credential (the server-side device is revoked by the next enrollment). */
  forgetDevice(): Promise<void>;
}

/** Shown on the PIN sign-in screen ("Welcome back, <name>"). */
export type EnrolledAccount = { name: string; email: string };

export type PinErrorReason =
  | 'wrong-pin'
  | 'device-locked'
  | 'device-not-enrolled'
  | 'activation-invalid'
  | 'weak-pin'
  | 'unsupported'
  | 'not-authorized'
  | 'network'
  | 'unknown';

export const PIN_ERROR_MESSAGES: Record<PinErrorReason, string> = {
  'wrong-pin': 'Incorrect PIN.',
  'device-locked': 'Too many wrong PINs. Ask your administrator for a new activation QR.',
  'device-not-enrolled': 'This phone is no longer set up. Ask your administrator for a new activation QR.',
  'activation-invalid': 'This activation link has expired or was already used. Ask your administrator for a new one.',
  'weak-pin': 'Choose a different PIN.',
  unsupported: 'PIN sign-in is available in the Android app.',
  'not-authorized': 'This account is not authorized for the CityPass scanner.',
  network: 'Could not reach the server. Check your connection and try again.',
  unknown: 'Something went wrong. Please try again.',
};

/** "Incorrect PIN. 3 attempts left." */
export function wrongPinMessage(attemptsLeft: number | undefined): string {
  if (attemptsLeft === undefined) return PIN_ERROR_MESSAGES['wrong-pin'];
  return `Incorrect PIN. ${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left.`;
}

export class PinAuthError extends Error {
  readonly reason: PinErrorReason;
  /** Only for `wrong-pin`. */
  readonly attemptsLeft?: number;

  constructor(reason: PinErrorReason, options: { attemptsLeft?: number; message?: string } = {}) {
    super(options.message ?? (reason === 'wrong-pin' ? wrongPinMessage(options.attemptsLeft) : PIN_ERROR_MESSAGES[reason]));
    this.name = 'PinAuthError';
    this.reason = reason;
    this.attemptsLeft = options.attemptsLeft;
  }
}

/** "Inspector", "Officer", "Street Sweepers", "CCTO Personnel", "Admin". */
export const ROLE_LABELS: Record<AccountRole, string> = {
  inspector: 'Inspector',
  officer: 'Officer',
  streetSweeper: 'Street Sweepers',
  ccto: 'CCTO Personnel',
  admin: 'Admin',
  superAdmin: 'Super Admin',
};

/** The roles to show as badges: a Super Admin (who holds every role) shows one "Super Admin". */
export function displayRoles(roles: readonly AccountRole[]): AccountRole[] {
  if (roles.includes('superAdmin')) return ['superAdmin'];
  return ACCOUNT_ROLES.filter((r) => roles.includes(r));
}

/** The staff roles set to `true` in a claims object, in `ACCOUNT_ROLES` order. Pure. */
export function rolesFromClaims(claims: Record<string, unknown> | null | undefined): AccountRole[] {
  return ACCOUNT_ROLES.filter((r) => claims?.[r] === true);
}

/** The part of an email before "@", or the whole value. */
export function emailLocalPart(email: string | null | undefined): string {
  const at = email?.indexOf('@') ?? -1;
  return email && at > 0 ? email.slice(0, at) : (email ?? '');
}

export type AuthUserInfo = { uid: string; email: string | null; displayName: string | null };

export function toStaffUser(user: AuthUserInfo, roles: AccountRole[]): StaffUser {
  const email = user.email ?? '';
  return {
    id: user.uid,
    name: user.displayName?.trim() || emailLocalPart(email) || 'Staff',
    email,
    roles,
  };
}
