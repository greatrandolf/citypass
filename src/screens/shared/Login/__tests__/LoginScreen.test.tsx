import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DeviceEventEmitter, Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { authService, type Session } from '@/services';

import { LoginScreen } from '..';
import { AppProviders } from '../../../../../jest/providers';
import { TEST_INSPECTOR, TEST_PASSWORD, type FakeAuthService } from '../../../../../jest/fakes';

const fakeAuth = authService as FakeAuthService;

async function renderLogin() {
  await render(
    <AppProviders>
      <LoginScreen />
    </AppProviders>,
  );
}

beforeEach(() => fakeAuth.__reset());
afterEach(() => jest.restoreAllMocks());

describe('LoginScreen (AC1)', () => {
  it('shows the brand, the sign-in card and labelled fields', async () => {
    await renderLogin();
    expect(screen.getByText('CityPass Verifier')).toBeOnTheScreen();
    expect(screen.getByText('Cebu City Field Inspector')).toHaveStyle({ color: Colors.light.headerAccent });
    expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
    expect(screen.getByText('Use your Cebu City inspector account.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Email')).toHaveProp('autoComplete', 'email');
    expect(screen.getByLabelText('Email')).toHaveProp('textContentType', 'username');
    expect(screen.getByLabelText('Password')).toHaveProp('autoComplete', 'current-password');
    expect(screen.getByLabelText('Password')).toHaveProp('textContentType', 'password');
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeOnTheScreen();
  });

  it('toggles password visibility', async () => {
    await renderLogin();
    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', false);
    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true);
  });

  it('validates before calling the service', async () => {
    const signIn = jest.spyOn(authService, 'signIn');
    await renderLogin();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your email')).toBeOnTheScreen();
    expect(screen.getByText('Enter your password')).toBeOnTheScreen();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('busy while signing in; Enter (submitEditing) on the password submits once', async () => {
    let resolve: (s: Session) => void = () => undefined;
    const signIn = jest.spyOn(authService, 'signIn').mockImplementation(() => new Promise<Session>((r) => (resolve = r)));
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), TEST_INSPECTOR.email);
    await fireEvent.changeText(screen.getByLabelText('Password'), TEST_PASSWORD);
    await fireEvent(screen.getByLabelText('Password'), 'submitEditing');
    const busy = screen.getByRole('button', { name: 'Signing in' });
    expect(busy).toBeBusy();
    await fireEvent.press(busy);
    expect(signIn).toHaveBeenCalledTimes(1);
    // On success the route guard swaps the screen out; the form stays busy until then.
    resolve(fakeAuth.__signInAs(TEST_INSPECTOR));
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
  });

  it('wrong credentials: the error banner, the password is cleared and never kept', async () => {
    await renderLogin();
    await fireEvent.changeText(screen.getByLabelText('Email'), TEST_INSPECTOR.email);
    await fireEvent.changeText(screen.getByLabelText('Password'), 'not-the-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(screen.getByLabelText('Password')).toHaveProp('value', '');
  });
});

describe('LoginScreen keyboard (LK-2, LK-3)', () => {
  const keyboard = (event: string, height: number) =>
    act(async () => {
      DeviceEventEmitter.emit(event, { endCoordinates: { height, screenX: 0, screenY: 0, width: 400 } });
    });

  it('compacts the brand area while the keyboard is open and restores it after', async () => {
    jest.useFakeTimers();
    try {
      await renderLogin();
      const subtitle = () => screen.getByTestId('login-subtitle', { includeHiddenElements: true });
      expect(subtitle()).toHaveProp('accessibilityElementsHidden', false);
      expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();

      await keyboard(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', 300);
      expect(subtitle()).toHaveProp('accessibilityElementsHidden', true);
      expect(subtitle()).toHaveProp('importantForAccessibility', 'no-hide-descendants');
      // The seal keeps its accessible name while compact.
      expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();
      await act(async () => {
        jest.runOnlyPendingTimers();
      });

      await keyboard(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', 0);
      expect(subtitle()).toHaveProp('accessibilityElementsHidden', false);
      expect(screen.getByLabelText('Password')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });
});
