/** ci-location-verification AC4: the web build of the CI Location tab. No camera or location API is touched. */
import { renderRouter, screen, type MockContextConfig } from 'expo-router/testing-library';

import { authService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { cameraControl } from '../../../../../jest/fakes/camera';
import { TEST_CI, type FakeAuthService } from '../../../../../jest/fakes';
import { locationModule } from '../../../../../jest/fakes/location';
import { CI_WEB_UNSUPPORTED, CiLocationScreen as WebCiLocationScreen } from '../CiLocationScreen.web';

const fakeAuth = authService as FakeAuthService;

/** The route map with the `.web.tsx` screen Metro picks for web. */
function webRoutes(): MockContextConfig {
  // appRoutes() is always the object form of MockContextConfig.
  const routes = appRoutes() as Record<string, unknown>;
  return { ...routes, '(app)/(scanner)/(tabs)/ci-location': { default: WebCiLocationScreen } } as MockContextConfig;
}

beforeEach(() => {
  fakeAuth.__reset();
  cameraControl.reset();
  fakeAuth.__signInAs(TEST_CI);
});

it('shows the Android-only message and renders no camera; no location call', async () => {
  await renderRouter(webRoutes(), { initialUrl: '/ci-location' });
  expect(await screen.findByText(CI_WEB_UNSUPPORTED)).toBeOnTheScreen();
  expect(CI_WEB_UNSUPPORTED).toBe('CI Location is available in the Android app.');
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(screen.queryByTestId('viewfinder')).toBeNull();
  expect(cameraControl.requestPermission).not.toHaveBeenCalled();
  expect(locationModule.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(locationModule.watchPositionAsync).not.toHaveBeenCalled();
  // The tab bar is the same as native.
  expect(screen.getByTestId('tab-ci-location')).toBeOnTheScreen();
});
