import { CameraView } from 'expo-camera';

import { CAN_OPEN_SETTINGS, isCameraAvailable } from '@/services/camera.web';

import { cameraControl } from '../../../jest/fakes/camera';

describe('web camera availability', () => {
  afterEach(() => cameraControl.reset());

  it('asks CameraView.isAvailableAsync (web only)', async () => {
    cameraControl.setAvailable(false);
    expect(await isCameraAvailable()).toBe(false);
    cameraControl.setAvailable(true);
    expect(await isCameraAvailable()).toBe(true);
    expect(CameraView.isAvailableAsync).toHaveBeenCalled();
  });

  it('treats a failing check as no camera', async () => {
    (CameraView.isAvailableAsync as jest.Mock).mockRejectedValueOnce(new Error('insecure context'));
    expect(await isCameraAvailable()).toBe(false);
  });

  it('has no settings page to open', () => {
    expect(CAN_OPEN_SETTINGS).toBe(false);
  });
});
