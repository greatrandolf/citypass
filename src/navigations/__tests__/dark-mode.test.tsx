import { act, renderRouter, screen } from 'expo-router/testing-library';

import { Colors } from '@/constants/theme';
import { authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_INSPECTOR, type FakeAuthService } from '../../../jest/fakes';
import { setOsColorScheme } from '../../../jest/os-color-scheme';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual<typeof import('../../../jest/os-color-scheme')>('../../../jest/os-color-scheme').colorSchemeModule,
);

const fakeAuth = authService as FakeAuthService;

afterEach(() => act(() => setOsColorScheme('light')));

describe('light and dark mode (AC11)', () => {
  it('dark mode uses the dark tokens; the header stays navy', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    setOsColorScheme('dark');
    await renderRouter(appRoutes(), { initialUrl: '/' });
    await screen.findByTestId('viewfinder');
    expect(screen.getByTestId('scanner-screen')).toHaveStyle({ backgroundColor: Colors.dark.surface });
    expect(screen.getByTestId('app-header')).toHaveStyle({ backgroundColor: Colors.light.header });
    expect(Colors.dark.header).toBe(Colors.light.header);
  });

  it('follows the OS setting live', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    await renderRouter(appRoutes(), { initialUrl: '/' });
    await screen.findByTestId('viewfinder');
    expect(screen.getByTestId('scanner-screen')).toHaveStyle({ backgroundColor: Colors.light.surface });
    await act(async () => setOsColorScheme('dark'));
    expect(screen.getByTestId('scanner-screen')).toHaveStyle({ backgroundColor: Colors.dark.surface });
  });
});
