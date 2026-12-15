/** Firebase auth service with `firebase/auth` mocked at module level (no network). */
import type { Auth, User } from 'firebase/auth';

import { AuthError, NO_APP_ROLE_MESSAGE } from '@/services/auth';
import { createFirebaseAuthService } from '@/services/auth.firebase';

import { createFakeDeviceCredentialStore } from '../../../jest/fakes/device-credential';

type StateCallback = (user: User | null) => void;

const mockAuthState: { user: User | null; listeners: Set<StateCallback> } = { user: null, listeners: new Set() };

function mockEmit(user: User | null) {
  mockAuthState.user = user;
  for (const l of [...mockAuthState.listeners]) l(user);
}

jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(async () => {
    mockEmit(null);
  }),
  onAuthStateChanged: jest.fn((_auth: unknown, cb: StateCallback) => {
    mockAuthState.listeners.add(cb);
    // Like Firebase: the current state is delivered asynchronously after subscribing.
    void Promise.resolve().then(() => mockAuthState.listeners.has(cb) && cb(mockAuthState.user));
    return () => mockAuthState.listeners.delete(cb);
  }),
}));

const firebaseAuth = jest.requireMock<{ signInWithEmailAndPassword: jest.Mock; signOut: jest.Mock }>('firebase/auth');

const fakeAuth = {} as Auth;

/** A Firebase user whose ID token carries `claims` (then `refreshed` after a forced refresh). */
function user(claims: Record<string, unknown>, refreshed: Record<string, unknown> = claims, over: Partial<User> = {}): User {
  return {
    uid: 'uid-1',
    email: 'testa.inspector@example.test',
    displayName: null,
    getIdTokenResult: jest.fn(async (force?: boolean) => ({ claims: force ? refreshed : claims })),
    ...over,
  } as unknown as User;
}

function setup() {
  const now = () => new Date('2026-11-25T01:00:00Z');
  // The PIN callables are not used by these email/password tests (see auth.firebase.pin.test.ts).
  const unused = async () => {
    throw new Error('not used');
  };
  return createFirebaseAuthService({
    getAuth: () => fakeAuth,
    now,
    activation: { checkActivation: unused, redeemActivationMobile: unused, signInWithPin: unused },
    credentials: createFakeDeviceCredentialStore(),
  });
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockAuthState.user = null;
  mockAuthState.listeners.clear();
  firebaseAuth.signInWithEmailAndPassword.mockReset();
  firebaseAuth.signOut.mockClear();
});

describe('createFirebaseAuthService', () => {
  it('signs in an inspector: roles from the ID token claims, name from the email', async () => {
    const u = user({ inspector: true });
    firebaseAuth.signInWithEmailAndPassword.mockImplementation(async (_a, email: string) => {
      expect(email).toBe('testa.inspector@example.test');
      return { user: u };
    });
    const session = await setup().signIn('  testa.inspector@example.test ', 'pw');
    expect(session).toEqual({
      user: { id: 'uid-1', name: 'testa.inspector', email: 'testa.inspector@example.test', roles: ['inspector'] },
      issuedAt: '2026-11-25T01:00:00.000Z',
    });
  });

  it('uses the display name and both roles when present', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({
      user: user({ inspector: true, officer: true }, undefined, { displayName: ' Testa Inspector ' }),
    });
    const session = await setup().signIn('a@example.test', 'pw');
    expect(session.user).toMatchObject({ name: 'Testa Inspector', roles: ['inspector', 'officer'] });
  });

  it('refreshes the token once when the claim is missing (granted after sign-in)', async () => {
    const u = user({}, { inspector: true });
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: u });
    expect((await setup().signIn('a@example.test', 'pw')).user.roles).toEqual(['inspector']);
    expect(u.getIdTokenResult).toHaveBeenCalledWith(true);
  });

  // user-accounts-role-access: `admin`, `streetSweeper` and `ccto` are staff roles now; only an
  // account without any staff role claim is refused.
  it('signs out an account with no staff role claim and rejects with not-authorized', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user({ team: 'north', officer: 'true' }) });
    const error = await setup()
      .signIn('a@example.test', 'pw')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthError);
    expect((error as AuthError).code).toBe('not-authorized');
    expect((error as AuthError).message).toBe('This account is not authorized for the CityPass scanner.');
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it.each([
    ['auth/invalid-credential', 'invalid-credentials'],
    ['auth/too-many-requests', 'too-many-requests'],
    ['auth/network-request-failed', 'network'],
    ['auth/internal-error', 'unknown'],
  ])('%s → %s', async (code, expected) => {
    firebaseAuth.signInWithEmailAndPassword.mockRejectedValue(Object.assign(new Error('x'), { code }));
    await expect(setup().signIn('a@example.test', 'pw')).rejects.toMatchObject({ code: expected });
  });

  it('restores a persisted scanner session, or null when signed out', async () => {
    expect(await setup().restoreSession()).toBeNull();
    mockAuthState.user = user({ inspector: true });
    expect((await setup().restoreSession())?.user.id).toBe('uid-1');
  });

  it('a restored account without a claim is signed out with not-authorized', async () => {
    mockAuthState.user = user({});
    await expect(setup().restoreSession()).rejects.toMatchObject({ code: 'not-authorized' });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  // ci-location-role AC22: staff roles without an app role are refused with no-app-role.
  it.each([[{ officer: true }], [{ ccto: true }], [{ admin: true }], [{ officer: true, admin: true }]])(
    'email/password sign-in with claims %j signs out and rejects with no-app-role',
    async (claims) => {
      firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user(claims) });
      const error = await setup()
        .signIn('a@example.test', 'pw')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AuthError);
      expect(error).toMatchObject({ code: 'no-app-role', message: NO_APP_ROLE_MESSAGE });
      expect(firebaseAuth.signOut).toHaveBeenCalled();
    },
  );

  it('a restored officer-only account is signed out with no-app-role', async () => {
    mockAuthState.user = user({ officer: true });
    await expect(setup().restoreSession()).rejects.toMatchObject({ code: 'no-app-role', message: NO_APP_ROLE_MESSAGE });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('a ciLocation-only account builds a session', async () => {
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValue({ user: user({ ciLocation: true }) });
    expect((await setup().signIn('a@example.test', 'pw')).user.roles).toEqual(['ciLocation']);
    mockAuthState.user = user({ ciLocation: true });
    expect((await setup().restoreSession())?.user.roles).toEqual(['ciLocation']);
  });

  it('reports an external sign-out once, but not its own', async () => {
    mockAuthState.user = user({ inspector: true });
    const service = setup();
    await service.restoreSession();
    const listener = jest.fn();
    service.onSessionChange(listener);
    await flush();
    expect(listener).not.toHaveBeenCalled();
    mockEmit(null);
    expect(listener).toHaveBeenCalledWith(null);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
