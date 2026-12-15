import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { setSweeperSessionUser } from '@/hooks/use-sweeper-board';
import { AuthError, authService, PinAuthError, type EnrolledAccount, type Session } from '@/services';

export type AuthStatus = 'restoring' | 'signed-out' | 'signed-in';

export type AuthContextValue = {
  status: AuthStatus;
  session: Session | null;
  /**
   * Why the user was signed out without asking (e.g. "This account is not authorized for the
   * CityPass scanner."). Shown on the login screen; cleared by the next sign-in attempt.
   */
  notice: string | null;
  /** Resolves with the new session; rejects with `AuthError`. */
  signIn: (email: string, password: string) => Promise<Session>;
  /** Signs out; `notice` is shown on the login screen (e.g. after the server refused the account). */
  signOut: (notice?: string) => Promise<void>;
  /** The account enrolled for PIN sign-in on this phone; undefined while loading, null when none. */
  enrolledAccount: EnrolledAccount | null | undefined;
  /** This device can keep a PIN credential (false on web); undefined while loading. */
  pinSupported: boolean | undefined;
  /** PIN sign-in on an enrolled phone. Rejects with `PinAuthError`. */
  pinSignIn: (pin: string) => Promise<Session>;
  /** Enrolls this phone with an activation token and a new PIN, then signs in. Rejects with `PinAuthError`. */
  activate: (token: string, pin: string) => Promise<Session>;
  /** Removes this phone's PIN credential. */
  forgetDevice: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type State = { status: AuthStatus; session: Session | null; notice: string | null };

const SIGNED_OUT: State = { status: 'signed-out', session: null, notice: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  // Server render and first client render both start in "restoring" so hydration matches.
  const [state, setAuthState] = useState<State>({ status: 'restoring', session: null, notice: null });
  /** Every state change goes through here, so the sweeper caches never outlive their account. */
  const setState = useCallback((next: State | ((s: State) => State)) => {
    if (typeof next !== 'function') setSweeperSessionUser(next.session?.user.id ?? null);
    setAuthState(next);
  }, []);

  const [enrolledAccount, setEnrolledAccount] = useState<EnrolledAccount | null | undefined>(undefined);
  const [pinSupported, setPinSupported] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let active = true;
    Promise.all([authService.isPinSupported(), authService.enrolledAccount()]).then(
      ([supported, enrolled]) => {
        if (!active) return;
        setPinSupported(supported);
        setEnrolledAccount(enrolled);
      },
      () => {
        if (!active) return;
        setPinSupported(false);
        setEnrolledAccount(null);
      },
    );
    authService.restoreSession().then(
      (session) => {
        if (active) setState(session ? { status: 'signed-in', session, notice: null } : SIGNED_OUT);
      },
      (error: unknown) => {
        // Only an authorization problem is worth explaining; anything else just shows the login form.
        const notice =
          error instanceof AuthError && (error.code === 'not-authorized' || error.code === 'no-app-role') ? error.message : null;
        if (active) setState({ ...SIGNED_OUT, notice });
      },
    );
    // Token expiry, or sign-in/out in another browser tab.
    const unsubscribe = authService.onSessionChange((session) => {
      if (active) setState(session ? { status: 'signed-in', session, notice: null } : SIGNED_OUT);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [setState]);

  const signIn = useCallback(async (email: string, password: string) => {
    setState((s) => (s.notice ? { ...s, notice: null } : s));
    const session = await authService.signIn(email, password);
    setState({ status: 'signed-in', session, notice: null });
    return session;
  }, [setState]);

  const signOut = useCallback(async (notice?: string) => {
    try {
      await authService.signOut();
    } finally {
      // Leave the scanner even if sign-out failed; restore will drop a bad session later.
      setState({ ...SIGNED_OUT, notice: notice ?? null });
    }
  }, [setState]);

  /** After a PIN failure that removed the credential (revoked phone), fall back to the email form. */
  const onPinError = useCallback((error: unknown) => {
    if (error instanceof PinAuthError && error.reason === 'device-not-enrolled') {
      setEnrolledAccount(null);
      setState((s) => ({ ...s, notice: error.message }));
    }
  }, [setState]);

  const pinSignIn = useCallback(
    async (pin: string) => {
      setState((s) => (s.notice ? { ...s, notice: null } : s));
      try {
        const session = await authService.signInWithPin(pin);
        setState({ status: 'signed-in', session, notice: null });
        return session;
      } catch (error) {
        onPinError(error);
        throw error;
      }
    },
    [onPinError, setState],
  );

  const activate = useCallback(async (token: string, pin: string) => {
    const session = await authService.activateWithPin(token, pin);
    setEnrolledAccount(await authService.enrolledAccount().catch(() => null));
    setState({ status: 'signed-in', session, notice: null });
    return session;
  }, [setState]);

  const forgetDevice = useCallback(async () => {
    await authService.forgetDevice();
    setEnrolledAccount(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signIn, signOut, enrolledAccount, pinSupported, pinSignIn, activate, forgetDevice }),
    [state, signIn, signOut, enrolledAccount, pinSupported, pinSignIn, activate, forgetDevice],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
