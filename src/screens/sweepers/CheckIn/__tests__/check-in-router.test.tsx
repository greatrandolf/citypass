/** sweeper-mobile-check-in AC-33: the web build of the check-in route. No camera or location API is touched. */
import { renderRouter, screen, type MockContextConfig } from 'expo-router/testing-library';

import { resetOutboxSession } from '@/hooks/use-check-in-outbox';
import { clearSweeperSession } from '@/hooks/use-sweeper-board';
import { authService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { TEST_SWEEPER, type FakeAuthService } from '../../../../../jest/fakes';
import { locationModule } from '../../../../../jest/fakes/location';
import { MON_0410 } from '../../../../../jest/fixtures/sweepers';
import { CheckInScreen as WebCheckInScreen, WEB_UNSUPPORTED } from '../CheckInScreen.web';

const fakeAuth = authService as FakeAuthService;

/** The route map with the `.web.tsx` screen Metro picks for web. */
function webRoutes(): MockContextConfig {
  // appRoutes() is always the object form of MockContextConfig.
  const routes = appRoutes() as Record<string, unknown>;
  return { ...routes, '(app)/sweepers/check-in/[routeId]': { default: WebCheckInScreen } } as MockContextConfig;
}

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0410 });
  fakeAuth.__reset();
  cameraControl.reset();
  clearSweeperSession();
  resetOutboxSession();
  fakeAuth.__signInAs(TEST_SWEEPER);
});
afterEach(() => jest.useRealTimers());

it('renders the Android-only message with no camera or location call', async () => {
  await renderRouter(webRoutes(), { initialUrl: '/sweepers/check-in/r1' });
  expect(await screen.findByText(WEB_UNSUPPORTED)).toBeOnTheScreen();
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(cameraControl.takePictureAsync).not.toHaveBeenCalled();
  expect(cameraControl.requestPermission).not.toHaveBeenCalled();
  expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(locationModule.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
});

it('the native route renders the check-in screen for the same URL', async () => {
  await renderRouter(appRoutes(), { initialUrl: '/sweepers/check-in/r1' });
  expect(await screen.findByTestId('check-in-route')).toBeOnTheScreen();
  expect(screen.queryByText(WEB_UNSUPPORTED)).toBeNull();
});
