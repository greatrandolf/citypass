import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { AuthError, authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_INSPECTOR, TEST_OFFICER, TEST_PASSWORD, type FakeAuthService } from '../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;

beforeEach(() => fakeAuth.__reset());
afterEach(() => jest.restoreAllMocks());

async function signInWithForm(email: string, password: string) {
  await fireEvent.changeText(await screen.findByLabelText('Email'), email);
  await fireEvent.changeText(screen.getByLabelText('Password'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
}

describe('auth gate (AC1, AC2)', () => {
  it.each(['/', '/results', '/account', '/result/scan-1'])('signed-out %s lands on /login', async (url) => {
    const r = await renderRouter(appRoutes(), { initialUrl: url });
    expect(await screen.findByText('Use your Cebu City inspector account.')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/login');
    expect(screen.queryByTestId('viewfinder')).toBeNull();
  });

  it('an inspector signs in and lands on the Scanner', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await signInWithForm(` ${TEST_INSPECTOR.email.toUpperCase()} `, TEST_PASSWORD);
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
    expect(screen.getByText('Cebu City Field Inspector')).toBeOnTheScreen();
  });

  it('an officer-only account sees the officer subtitle', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/login' });
    await signInWithForm(TEST_OFFICER.email, TEST_PASSWORD);
    expect(await screen.findByText('Cebu City Officer')).toBeOnTheScreen();
  });

  it('wrong credentials show "Incorrect email or password."', async () => {
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await signInWithForm(TEST_INSPECTOR.email, 'wrong-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(r.getPathname()).toBe('/login');
  });

  it('an account without a scanner claim is refused with the not-authorized message', async () => {
    jest.spyOn(authService, 'signIn').mockRejectedValueOnce(new AuthError('not-authorized'));
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    await signInWithForm('clerk@example.test', 'x');
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass scanner.');
    expect(r.getPathname()).toBe('/login');
  });

  it('a stored session survives a reload (restores straight into the Scanner)', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });

  it('a restore refused as not-authorized shows the notice on /login', async () => {
    fakeAuth.__failNext(new AuthError('not-authorized'));
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByRole('alert')).toHaveTextContent('This account is not authorized for the CityPass scanner.');
    expect(r.getPathname()).toBe('/login');
  });

  it('signed-in /login redirects to the Scanner', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
  });

  it('a sign-out elsewhere (token expiry, other tab) returns to /login', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    await act(async () => fakeAuth.__emitSessionChange(null));
    await waitFor(() => expect(r.getPathname()).toBe('/login'));
  });

  it('shows the bottom tabs Scanner / Results / Account (AC3)', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('tab-scanner')).toBeOnTheScreen();
    expect(screen.getByTestId('tab-results')).toBeOnTheScreen();
    expect(screen.getByTestId('tab-account')).toBeOnTheScreen();
    expect(screen.getAllByText('Scanner').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Results').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Account').length).toBeGreaterThan(0);
  });
});
