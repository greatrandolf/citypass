/**
 * TEST-ONLY service instances for Jest. `jest.setup.tsx` mocks `@/services/instances` with these, so
 * `@/services`' `authService` / `activationService` / `scanService` / `sweeperService` / `ciLocationService` / `deviceCredentialStore` are
 * in-memory fakes in every test (no network, no SecureStore).
 */
export * from './auth';
export * from './ci-location';
export * from './data';
export * from './device-credential';
export * from './scans';
export * from './sweepers';

import { createFakeActivationService, createFakeAuthService } from './auth';
import { createFakeCiLocationService } from './ci-location';
import { createFakeDeviceCredentialStore } from './device-credential';
import { createFakeScanService } from './scans';
import { createFakeSweeperService } from './sweepers';

export function createFakeInstances() {
  const deviceCredentialStore = createFakeDeviceCredentialStore();
  return {
    authService: createFakeAuthService(deviceCredentialStore),
    activationService: createFakeActivationService(),
    scanService: createFakeScanService(),
    sweeperService: createFakeSweeperService(),
    ciLocationService: createFakeCiLocationService(),
    deviceCredentialStore,
  };
}
