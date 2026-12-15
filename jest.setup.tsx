/* Global Jest setup: RNTL matchers, in-memory service fakes, and lightweight mocks for native-only modules. */
import '@testing-library/react-native/matchers';

// The app's Firebase auth/scan services are replaced by in-memory fakes with synthetic data.
jest.mock('@/services/instances', () => require('./jest/fakes').createFakeInstances());

// Camera: a prop-keeping View plus controllable permission and availability.
jest.mock('expo-camera', () => require('./jest/fakes/camera').cameraModule);

// On-device OCR: unsupported by default (like web); card-capture tests switch it on.
jest.mock('@/services/text-recognition', () => require('./jest/fakes/text-recognition').textRecognitionModule);

// Kept report photos: no disk access; tests inspect what was kept or deleted.
jest.mock('@/services/report-photo-files', () => require('./jest/fakes/report-photo-files').reportPhotoFilesModule);

// Street Sweepers (sweeper-mobile-check-in): controllable location, deterministic UUIDs, and an
// in-memory outbox folder (no disk access).
jest.mock('expo-location', () => require('./jest/fakes/location').locationModule);
jest.mock('expo-crypto', () => require('./jest/fakes/crypto').cryptoModule);
jest.mock('@/services/check-in-outbox-files', () => require('./jest/fakes/check-in-outbox-files').checkInOutboxFilesModule);

// Inspection reports (inspector-reports-log): an in-memory report outbox folder (no disk access).
jest.mock('@/services/report-outbox-files', () => require('./jest/fakes/report-outbox-files').reportOutboxFilesModule);

// Safe-area insets of zero.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Icons are decorative; render a plain View instead of loading the symbol font.
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: (props: object) => <View {...props} /> };
});

// Firebase Auth's native persistence imports AsyncStorage; Jest uses the package's in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The report-photo store is a module singleton: start every test with no kept photo.
beforeEach(() => {
  require('@/services/report-photos').reportPhotos.clear();
  require('./jest/fakes/report-photo-files').reportPhotoFilesControl.reset();
  require('./jest/fakes/location').locationControl.reset();
  require('./jest/fakes/crypto').cryptoControl.reset();
  require('./jest/fakes/check-in-outbox-files').outboxFilesControl.reset();
  require('./jest/fakes/report-outbox-files').reportOutboxFilesControl.reset();
});
