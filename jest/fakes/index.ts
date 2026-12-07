/**
 * TEST-ONLY service instances for Jest. `jest.setup.tsx` mocks `@/services/instances` with these, so
 * `@/services`' `authService` / `activationService` / `scanService` / `sweeperService` / `deviceCredentialStore` are
 * in-memory fakes in every test (no network, no SecureStore).
 */
export * from './auth';
export * from './data';
export * from './device-credential';
export * from './scans';
export * from './sweepers';

import { createFakeActivationService, createFakeAuthService } from './auth';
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
    deviceCredentialStore,
  };
}
