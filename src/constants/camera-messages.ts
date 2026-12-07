/** Camera permission and error copy shared by the Scanner viewfinder and the activation scanner. */
export const CAMERA_MESSAGES = {
  loading: 'Starting camera…',
  unavailable: "No camera found. Use a phone or computer with a camera to scan the ID's QR code.",
  ask: 'Allow camera access to scan vendor ID QR codes.',
  deniedNative: 'Camera access is off. Turn it on in Settings to scan QR codes.',
  deniedWeb: "Camera access is blocked. Allow the camera in your browser's site settings, then reload the page.",
  error: 'The camera could not start. Close other apps that use the camera, then try again.',
} as const;
