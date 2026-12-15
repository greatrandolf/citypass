/**
 * Firebase Authentication implementation of `AuthService`: email/password, plus PIN sign-in on an
 * enrolled phone (a server-verified PIN and a device secret, exchanged for a custom token). Only
 * `instances.ts` wires it up. Firebase owns persistence and token refresh; the app stores no token
 * or password. A signed-in user must carry at least one app role claim (`inspector`, `ciLocation` or
 * `streetSweeper`): a user with no staff role claim is signed out with `not-authorized`, and one with
 * only other staff roles (officer, CCTO, admin) with `no-app-role` (ci-location-role D4). Email and
 * password sign-in, restore, session changes and PIN sign-in all go through `buildSession`. (An
 * inactive `officers/{uid}` doc is caught by the first callable's `permission-denied`.)
 */
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithCustomToken as firebaseSignInWithCustomToken,
  signOut as firebaseSignOut,
  type Auth,
  type User,
  type UserCredential,
} from 'firebase/auth';

import type { ActivationApi } from '@/services/activation';
import { toPinAuthError } from '@/services/activation';
import {
  AuthError,
  hasAnyModule,
  PinAuthError,
  rolesFromClaims,
  toStaffUser,
  type AccountRole,
  type AuthService,
  type Session,
  type SessionListener,
} from '@/services/auth';
import type { DeviceCredentialStore } from '@/services/device-credential.types';
import { toAuthError } from '@/services/firebase/errors';

export type FirebaseAuthDeps = {
  getAuth: () => Auth;
  now?: () => Date;
  /** Activation / PIN callables. */
  activation: ActivationApi;
  /** Where this phone's device credential lives (SecureStore; unsupported on web). */
  credentials: DeviceCredentialStore;
  /** Shown to admins as the enrolled phone (expo-device model name). */
  deviceLabel?: () => string;
  /** Injected for tests; defaults to Firebase's `signInWithCustomToken`. */
  signInWithCustomToken?: (auth: Auth, token: string) => Promise<UserCredential>;
};

/** Resolves with the first auth-state emission (the restored user or null). */
function firstAuthState(auth: Auth): Promise<User | null> {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribe();
        resolve(user);
      },
      (error) => {
        unsubscribe();
        reject(error);
      },
    );
  });
}

async function rolesOf(user: User): Promise<AccountRole[]> {
  const roles = rolesFromClaims((await user.getIdTokenResult()).claims);
  if (roles.length > 0) return roles;
  // The claim may have been granted after this ID token was minted: refresh once.
  return rolesFromClaims((await user.getIdTokenResult(true)).claims);
}

export function createFirebaseAuthService({
  getAuth,
  now = () => new Date(),
  activation,
  credentials,
  deviceLabel = () => 'Phone',
  signInWithCustomToken = firebaseSignInWithCustomToken,
}: FirebaseAuthDeps): AuthService {
  let current: Session | null = null;
  /** Auth-state events are ignored until the session has been restored or signed in once. */
  let ready = false;
  /** signIn/signOut in progress: their own auth-state events are not external changes. */
  let busy = 0;

  async function quietSignOut(auth: Auth) {
    await firebaseSignOut(auth).catch(() => undefined);
  }

  /**
   * Builds the session, or signs out and throws `AuthError`: `not-authorized` without a staff role
   * claim, `no-app-role` with staff roles but no app role.
   */
  async function buildSession(auth: Auth, user: User): Promise<Session> {
    let roles: AccountRole[];
    try {
      roles = await rolesOf(user);
    } catch (error) {
      throw toAuthError(error);
    }
    if (roles.length === 0) {
      await quietSignOut(auth);
      throw new AuthError('not-authorized');
    }
    if (!hasAnyModule(roles)) {
      await quietSignOut(auth);
      throw new AuthError('no-app-role');
    }
    return { user: toStaffUser(user, roles), issuedAt: now().toISOString() };
  }

  /** Signs in with a custom token from our backend and builds the session (as `signIn` does). */
  async function signInWithToken(customToken: string): Promise<Session> {
    const auth = getAuth();
    let user: User;
    try {
      user = (await signInWithCustomToken(auth, customToken)).user;
    } catch (error) {
      const mapped = toAuthError(error);
      throw new PinAuthError(mapped.code === 'network' ? 'network' : 'unknown');
    }
    try {
      current = await buildSession(auth, user);
    } catch (error) {
      await quietSignOut(auth);
      current = null;
      if (error instanceof AuthError && (error.code === 'not-authorized' || error.code === 'no-app-role')) {
        throw new PinAuthError(error.code);
      }
      throw toPinAuthError(error);
    }
    ready = true;
    return current;
  }

  return {
    async signIn(email, password) {
      const auth = getAuth();
      busy++;
      try {
        let user: User;
        try {
          user = (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
        } catch (error) {
          throw toAuthError(error);
        }
        try {
          current = await buildSession(auth, user);
        } catch (error) {
          // Never leave a Firebase user signed in without a scanner session.
          await quietSignOut(auth);
          current = null;
          throw error;
        }
        ready = true;
        return current;
      } finally {
        busy--;
      }
    },

    async signOut() {
      current = null;
      busy++;
      try {
        await firebaseSignOut(getAuth());
      } finally {
        busy--;
      }
    },

    async restoreSession() {
      const auth = getAuth();
      try {
        const user = await firstAuthState(auth);
        current = user ? await buildSession(auth, user) : null;
        return current;
      } catch (error) {
        current = null;
        throw toAuthError(error);
      } finally {
        ready = true;
      }
    },

    onSessionChange(listener: SessionListener) {
      return onAuthStateChanged(getAuth(), (user) => {
        if (!ready || busy > 0) return;
        if (!user) {
          if (current) {
            current = null;
            listener(null);
          }
          return;
        }
        if (current?.user.id === user.uid) return;
        // Another tab signed in as a different user: build that user's session.
        buildSession(getAuth(), user).then(
          (session) => {
            current = session;
            listener(session);
          },
          () => {
            current = null;
            listener(null);
          },
        );
      });
    },

    async activateWithPin(token, pin) {
      if (!(await credentials.isSupported())) throw new PinAuthError('unsupported');
      busy++;
      try {
        let redeemed;
        try {
          redeemed = await activation.redeemActivationMobile({ token, pin, deviceLabel: deviceLabel() });
        } catch (error) {
          throw toPinAuthError(error);
        }
        // Saved before signing in: the secret is returned only once, and the phone is now enrolled.
        await credentials.save({
          uid: redeemed.uid,
          deviceId: redeemed.deviceId,
          deviceSecret: redeemed.deviceSecret,
          name: redeemed.name,
          email: redeemed.email,
        });
        return await signInWithToken(redeemed.customToken);
      } finally {
        busy--;
      }
    },

    async signInWithPin(pin) {
      const credential = await credentials.load();
      if (!credential) throw new PinAuthError('device-not-enrolled');
      busy++;
      try {
        let customToken: string;
        try {
          ({ customToken } = await activation.signInWithPin({
            deviceId: credential.deviceId,
            deviceSecret: credential.deviceSecret,
            pin,
          }));
        } catch (error) {
          const mapped = toPinAuthError(error);
          // Revoked or replaced on the server: this phone's credential is useless now.
          if (mapped.reason === 'device-not-enrolled') await credentials.clear().catch(() => undefined);
          throw mapped;
        }
        return await signInWithToken(customToken);
      } finally {
        busy--;
      }
    },

    async isPinSupported() {
      return credentials.isSupported();
    },

    async enrolledAccount() {
      if (!(await credentials.isSupported())) return null;
      const credential = await credentials.load().catch(() => null);
      return credential ? { name: credential.name, email: credential.email } : null;
    },

    async forgetDevice() {
      await credentials.clear();
    },
  };
}
