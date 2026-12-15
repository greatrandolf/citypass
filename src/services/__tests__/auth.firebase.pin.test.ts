/**
 * UA28: PIN activation and sign-in in the Firebase auth service, with injected fakes (no network).
 * ci-location-role AC22, AC23, AC25: the app-role rule on the PIN channel.
 */
import type { Auth, User, UserCredential } from 'firebase/auth';

import { createActivationApi, createActivationService, toPinAuthError, type ActivationApi } from '@/services/activation';
import { AuthError, NO_APP_ROLE_MESSAGE, PinAuthError } from '@/services/auth';
import { createFirebaseAuthService } from '@/services/auth.firebase';

import { createFakeDeviceCredentialStore } from '../../../jest/fakes/device-credential';

jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(async () => undefined),
  onAuthStateChanged: jest.fn(() => () => undefined),
}));
const firebaseAuth = jest.requireMock<{ signInWithEmailAndPassword: jest.Mock; signOut: jest.Mock }>('firebase/auth');

const fakeAuth = {} as Auth;
const SECRET = 'S'.repeat(43);
const DEVICE = 'd'.repeat(32);

function user(claims: Record<string, unknown>): User {
  return {
    uid: 'uid-1',
    email: 'qa.inspector@example.test',
    displayName: 'QA Inspector',
    getIdTokenResult: jest.fn(async () => ({ claims })),
  } as unknown as User;
}

const fnError = (code: string, details: object) => Object.assign(new Error('x'), { code: `functions/${code}`, details });

function setup(claims: Record<string, unknown> = { inspector: true }) {
  const credentials = createFakeDeviceCredentialStore();
  const save = jest.spyOn(credentials, 'save');
  const signInWithCustomToken = jest.fn(async (_auth: Auth, _token: string) => ({ user: user(claims) }) as unknown as UserCredential);
  const activation: jest.Mocked<ActivationApi> = {
    checkActivation: jest.fn(),
    redeemActivationMobile: jest.fn(async (_req: Parameters<ActivationApi['redeemActivationMobile']>[0]) => ({
      uid: 'uid-1',
      deviceId: DEVICE,
      deviceSecret: SECRET,
      customToken: 'custom-1',
      name: 'QA Inspector',
      email: 'qa.inspector@example.test',
      roles: ['inspector' as const],
    })),
    signInWithPin: jest.fn(async (_req: Parameters<ActivationApi['signInWithPin']>[0]) => ({ customToken: 'custom-2' })),
  };
  const service = createFirebaseAuthService({
    getAuth: () => fakeAuth,
    now: () => new Date('2026-11-30T01:00:00Z'),
    activation,
    credentials,
    deviceLabel: () => 'Test Phone',
    signInWithCustomToken,
  });
  return { service, credentials, save, signInWithCustomToken, activation };
}

beforeEach(() => jest.clearAllMocks());

describe('activateWithPin', () => {
  it('redeems, saves the credential BEFORE signing in with the custom token, and builds the session', async () => {
    const t = setup();
    const session = await t.service.activateWithPin('tok', '480215');
    expect(t.activation.redeemActivationMobile).toHaveBeenCalledWith({ token: 'tok', pin: '480215', deviceLabel: 'Test Phone' });
    expect(t.save).toHaveBeenCalledWith({
      uid: 'uid-1',
      deviceId: DEVICE,
      deviceSecret: SECRET,
      name: 'QA Inspector',
      email: 'qa.inspector@example.test',
    });
    expect(t.save.mock.invocationCallOrder[0]).toBeLessThan(t.signInWithCustomToken.mock.invocationCallOrder[0]);
    expect(t.signInWithCustomToken).toHaveBeenCalledWith(fakeAuth, 'custom-1');
    expect(session.user).toMatchObject({ id: 'uid-1', roles: ['inspector'] });
    // The PIN is never stored on the phone.
    expect(JSON.stringify(t.credentials.__value())).not.toContain('480215');
  });

  it('saves nothing when the redemption fails', async () => {
    const t = setup();
    t.activation.redeemActivationMobile.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'activation-invalid' }));
    await expect(t.service.activateWithPin('tok', '480215')).rejects.toMatchObject({ reason: 'activation-invalid' });
    expect(t.save).not.toHaveBeenCalled();
    expect(t.signInWithCustomToken).not.toHaveBeenCalled();
    expect(t.credentials.__value()).toBeNull();
  });

  it('maps a weak PIN to the server rule and refuses unsupported devices', async () => {
    const t = setup();
    t.activation.redeemActivationMobile.mockRejectedValueOnce(fnError('invalid-argument', { fieldErrors: { pin: 'Enter exactly 6 digits' } }));
    await expect(t.service.activateWithPin('tok', '1')).rejects.toMatchObject({ reason: 'weak-pin', message: 'Enter exactly 6 digits' });
    t.credentials.__setSupported(false);
    await expect(t.service.activateWithPin('tok', '480215')).rejects.toMatchObject({ reason: 'unsupported' });
    expect(t.activation.redeemActivationMobile).toHaveBeenCalledTimes(1);
  });
});

describe('signInWithPin', () => {
  async function enrolled(claims?: Record<string, unknown>) {
    const t = setup(claims);
    await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'QA Inspector', email: 'qa.inspector@example.test' });
    return t;
  }

  it('sends { deviceId, deviceSecret, pin } from the store and signs in', async () => {
    const t = await enrolled();
    const session = await t.service.signInWithPin('480215');
    expect(t.activation.signInWithPin).toHaveBeenCalledWith({ deviceId: DEVICE, deviceSecret: SECRET, pin: '480215' });
    expect(t.signInWithCustomToken).toHaveBeenCalledWith(fakeAuth, 'custom-2');
    expect(session.user.id).toBe('uid-1');
  });

  it('surfaces attemptsLeft for a wrong PIN', async () => {
    const t = await enrolled();
    t.activation.signInWithPin.mockRejectedValueOnce(fnError('permission-denied', { reason: 'wrong-pin', attemptsLeft: 3 }));
    const error = await t.service.signInWithPin('135790').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PinAuthError);
    expect(error).toMatchObject({ reason: 'wrong-pin', attemptsLeft: 3, message: 'Incorrect PIN. 3 attempts left.' });
    expect(t.credentials.__value()).not.toBeNull();
  });

  it('device-not-enrolled clears the stored credential; device-locked keeps it', async () => {
    const t = await enrolled();
    t.activation.signInWithPin.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'device-locked' }));
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'device-locked' });
    expect(t.credentials.__value()).not.toBeNull();
    t.activation.signInWithPin.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'device-not-enrolled' }));
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'device-not-enrolled' });
    expect(t.credentials.__value()).toBeNull();
    expect(await t.service.enrolledAccount()).toBeNull();
  });

  it('without a credential it fails as not enrolled, offline as network', async () => {
    const t = setup();
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'device-not-enrolled' });
    expect(t.activation.signInWithPin).not.toHaveBeenCalled();
    const e = await enrolled();
    e.activation.signInWithPin.mockRejectedValueOnce(fnError('internal', {}));
    await expect(e.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'network' });
  });
});

describe('staff roles', () => {
  it.each([
    [{ streetSweeper: true }, ['streetSweeper']],
    [{ ciLocation: true }, ['ciLocation']],
  ])(
    'claims %p get a session (PIN and email)',
    async (claims, roles) => {
      const t = setup(claims);
      await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'N', email: 'e@example.test' });
      expect((await t.service.signInWithPin('480215')).user.roles).toEqual(roles);
      firebaseAuth.signInWithEmailAndPassword.mockResolvedValueOnce({ user: user(claims) });
      expect((await t.service.signIn('e@example.test', 'pw')).user.roles).toEqual(roles);
    },
  );

  // ci-location-role AC22: staff roles without an app role are refused on both channels.
  it.each([[{ ccto: true }], [{ admin: true }], [{ officer: true }]])('claims %p are refused with no-app-role (PIN and email)', async (claims) => {
    const t = setup(claims);
    await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'N', email: 'e@example.test' });
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'no-app-role', message: NO_APP_ROLE_MESSAGE });
    // The enrolled credential is kept: the role may be granted again.
    expect(t.credentials.__value()).not.toBeNull();
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValueOnce({ user: user(claims) });
    await expect(t.service.signIn('e@example.test', 'pw')).rejects.toMatchObject({ code: 'no-app-role', message: NO_APP_ROLE_MESSAGE });
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('no staff claim is still rejected', async () => {
    const t = setup({ team: 'north' });
    await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'N', email: 'e@example.test' });
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'not-authorized' });
    firebaseAuth.signInWithEmailAndPassword.mockResolvedValueOnce({ user: user({ team: 'north' }) });
    const error = await t.service.signIn('e@example.test', 'pw').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthError);
    expect((error as AuthError).code).toBe('not-authorized');
    expect(firebaseAuth.signOut).toHaveBeenCalled();
  });

  it('enrolledAccount exposes only the name and email', async () => {
    const t = setup();
    await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'QA Inspector', email: 'qa@example.test' });
    expect(await t.service.enrolledAccount()).toEqual({ name: 'QA Inspector', email: 'qa@example.test' });
    await t.service.forgetDevice();
    expect(await t.service.enrolledAccount()).toBeNull();
  });
});

describe('account with no sign-in user on the server', () => {
  it('maps auth-user-missing to a clear message that the QR still works', async () => {
    const { toPinAuthError } = jest.requireActual('@/services/activation') as typeof import('@/services/activation');
    const error = toPinAuthError(fnError('failed-precondition', { reason: 'auth-user-missing' }));
    expect(error).toBeInstanceOf(PinAuthError);
    expect(error.reason).toBe('account-not-ready');
    expect(error.message).toMatch(/Your activation QR still works\.$/);
  });
});

describe('app channel (ci-location-role AC23, AC25)', () => {
  it('toPinAuthError maps failed-precondition no-app-role', () => {
    const error = toPinAuthError(fnError('failed-precondition', { reason: 'no-app-role' }));
    expect(error).toBeInstanceOf(PinAuthError);
    expect(error).toMatchObject({ reason: 'no-app-role', message: NO_APP_ROLE_MESSAGE });
  });

  it('checkActivation sends { token, channel: "mobile" }', async () => {
    const call = jest.fn(async () => ({ name: 'N', email: 'e@example.test', emailMasked: 'e***@example.test', roles: ['ciLocation'], expiresAt: '' }));
    await createActivationApi(call as never).checkActivation('tok');
    expect(call).toHaveBeenCalledWith('checkActivation', { token: 'tok', channel: 'mobile' });
  });

  it('ActivationService.check refuses a preview without an app role even when the server returned it', async () => {
    const api = { checkActivation: jest.fn(), redeemActivationMobile: jest.fn(), signInWithPin: jest.fn() } as unknown as jest.Mocked<ActivationApi>;
    const service = createActivationService(api);
    api.checkActivation.mockResolvedValueOnce({ name: 'N', email: 'e@example.test', emailMasked: 'e', roles: ['officer'], expiresAt: '' });
    await expect(service.check('tok')).rejects.toMatchObject({ reason: 'no-app-role' });
    api.checkActivation.mockResolvedValueOnce({ name: 'N', email: 'e@example.test', emailMasked: 'e', roles: ['ciLocation'], expiresAt: '' });
    await expect(service.check('tok')).resolves.toEqual({ name: 'N', email: 'e@example.test', roles: ['ciLocation'] });
    api.checkActivation.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'no-app-role' }));
    await expect(service.check('tok')).rejects.toMatchObject({ reason: 'no-app-role' });
  });

  it('a server no-app-role on PIN sign-in keeps the credential and creates no session', async () => {
    const t = setup();
    await t.credentials.save({ uid: 'uid-1', deviceId: DEVICE, deviceSecret: SECRET, name: 'N', email: 'e@example.test' });
    t.activation.signInWithPin.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'no-app-role' }));
    await expect(t.service.signInWithPin('480215')).rejects.toMatchObject({ reason: 'no-app-role' });
    expect(t.signInWithCustomToken).not.toHaveBeenCalled();
    expect(await t.service.enrolledAccount()).toEqual({ name: 'N', email: 'e@example.test' });
  });

  it('a server no-app-role on activation saves nothing', async () => {
    const t = setup();
    t.activation.redeemActivationMobile.mockRejectedValueOnce(fnError('failed-precondition', { reason: 'no-app-role' }));
    await expect(t.service.activateWithPin('tok', '480215')).rejects.toMatchObject({ reason: 'no-app-role' });
    expect(t.save).not.toHaveBeenCalled();
  });
});
