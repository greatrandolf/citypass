/** TEST-ONLY in-memory AuthService (replaces Firebase Auth and the PIN callables in Jest). */
import type { ActivationService } from '@/services/activation';
import {
  AuthError,
  hasAnyModule,
  PinAuthError,
  type AuthService,
  type Session,
  type SessionListener,
  type StaffUser,
} from '@/services/auth';
import { validatePin } from '@/utils/pin';

import { FAKE_ACTIVATIONS, TEST_CI, TEST_INSPECTOR, TEST_INSPECTOR_CI, TEST_OFFICER, TEST_PASSWORD } from './data';
import type { FakeDeviceCredentialStore } from './device-credential';

export type FakeAuthService = AuthService & {
  /** Next signIn/signOut/restore call rejects with `error`. */
  __failNext(error: Error): void;
  /** Simulates an external session change (e.g. sign-out in another tab). */
  __emitSessionChange(session: Session | null): void;
  /** Forgets the persisted session, the fake server's devices and used tokens. */
  __reset(): void;
  /** The session a reload would restore (null when signed out). */
  __persisted(): Session | null;
  /** Persists a session for `user` directly (as if signed in earlier). */
  __signInAs(user: StaffUser): Session;
  /** Enrolls this phone for `user` with `pin` (credential + fake server state), as if activated earlier. */
  __enroll(user: StaffUser, pin: string): void;
  /** Fake server: the enrolled device is now locked / revoked. */
  __setDeviceStatus(status: 'active' | 'locked' | 'revoked'): void;
};

const ACCOUNTS: readonly StaffUser[] = [TEST_INSPECTOR, TEST_OFFICER, TEST_CI, TEST_INSPECTOR_CI];
const MAX_ATTEMPTS = 5;

type FakeDevice = { deviceId: string; deviceSecret: string; user: StaffUser; pin: string; failed: number; status: 'active' | 'locked' | 'revoked' };

export function createFakeAuthService(credentials: FakeDeviceCredentialStore): FakeAuthService {
  let persisted: Session | null = null;
  let pendingFailure: Error | null = null;
  let device: FakeDevice | null = null;
  let usedTokens = new Set<string>();
  let seq = 0;
  const listeners = new Set<SessionListener>();

  function takeFailure() {
    const failure = pendingFailure;
    pendingFailure = null;
    if (failure) throw failure;
  }

  const sessionFor = (user: StaffUser): Session => ({ user: { ...user, roles: [...user.roles] }, issuedAt: new Date().toISOString() });

  /** Like `buildSession` in `auth.firebase.ts`: an account without an app role is signed out (ci-location-role D4). */
  function appSession(user: StaffUser): Session {
    if (!hasAnyModule(user.roles)) {
      persisted = null;
      throw new AuthError('no-app-role');
    }
    persisted = sessionFor(user);
    return persisted;
  }

  function enroll(user: StaffUser, pin: string) {
    seq++;
    device = {
      deviceId: `fakedevice${seq}`.padEnd(32, '0'),
      deviceSecret: `fakesecret${seq}`.padEnd(43, 's'),
      user,
      pin,
      failed: 0,
      status: 'active',
    };
    return device;
  }

  return {
    __failNext(error) {
      pendingFailure = error;
    },
    __emitSessionChange(session) {
      persisted = session;
      for (const listener of [...listeners]) listener(session);
    },
    __reset() {
      persisted = null;
      pendingFailure = null;
      device = null;
      usedTokens = new Set();
    },
    __persisted: () => persisted,
    __signInAs(user) {
      persisted = sessionFor(user);
      return persisted;
    },
    __enroll(user, pin) {
      const d = enroll(user, pin);
      void credentials.save({ uid: user.id, deviceId: d.deviceId, deviceSecret: d.deviceSecret, name: user.name, email: user.email });
    },
    __setDeviceStatus(status) {
      if (device) device.status = status;
    },

    onSessionChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    async signIn(email, password) {
      takeFailure();
      const user = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());
      if (!user || password !== TEST_PASSWORD) throw new AuthError('invalid-credentials');
      return appSession(user);
    },

    async signOut() {
      takeFailure();
      persisted = null;
    },

    async restoreSession() {
      takeFailure();
      return persisted ? appSession(persisted.user) : null;
    },

    async activateWithPin(token, pin) {
      takeFailure();
      if (!(await credentials.isSupported())) throw new PinAuthError('unsupported');
      const rule = validatePin(pin);
      if (rule) throw new PinAuthError('weak-pin', { message: rule });
      const user = FAKE_ACTIVATIONS[token];
      if (!user || usedTokens.has(token)) throw new PinAuthError('activation-invalid');
      // The server refuses before anything is written: the token stays unused.
      if (!hasAnyModule(user.roles)) throw new PinAuthError('no-app-role');
      usedTokens.add(token);
      const d = enroll(user, pin);
      await credentials.save({ uid: user.id, deviceId: d.deviceId, deviceSecret: d.deviceSecret, name: user.name, email: user.email });
      persisted = sessionFor(user);
      return persisted;
    },

    async signInWithPin(pin) {
      takeFailure();
      const credential = await credentials.load();
      if (!credential) throw new PinAuthError('device-not-enrolled');
      if (!device || device.deviceId !== credential.deviceId || device.status === 'revoked') {
        await credentials.clear();
        throw new PinAuthError('device-not-enrolled');
      }
      if (device.status === 'locked') throw new PinAuthError('device-locked');
      if (pin !== device.pin) {
        device.failed++;
        if (device.failed >= MAX_ATTEMPTS) {
          device.status = 'locked';
          throw new PinAuthError('device-locked');
        }
        throw new PinAuthError('wrong-pin', { attemptsLeft: MAX_ATTEMPTS - device.failed });
      }
      device.failed = 0;
      // Correct PIN but no app role any more: no session; the phone stays enrolled.
      if (!hasAnyModule(device.user.roles)) throw new PinAuthError('no-app-role');
      persisted = sessionFor(device.user);
      return persisted;
    },

    async isPinSupported() {
      return credentials.isSupported();
    },

    async enrolledAccount() {
      if (!(await credentials.isSupported())) return null;
      const c = await credentials.load();
      return c ? { name: c.name, email: c.email } : null;
    },

    async forgetDevice() {
      await credentials.clear();
    },
  };
}

/** TEST-ONLY activation check over the same fake activation links. */
export type FakeActivationService = ActivationService & { __failNext(error: Error): void };

export function createFakeActivationService(): FakeActivationService {
  let pendingFailure: Error | null = null;
  return {
    __failNext(error) {
      pendingFailure = error;
    },
    async check(token) {
      const failure = pendingFailure;
      pendingFailure = null;
      if (failure) throw failure;
      const user = FAKE_ACTIVATIONS[token];
      if (!user) throw new PinAuthError('activation-invalid');
      // The app channel (`channel: 'mobile'`) refuses accounts without an app role.
      if (!hasAnyModule(user.roles)) throw new PinAuthError('no-app-role');
      return { name: user.name, email: user.email, roles: [...user.roles] };
    },
  };
}
