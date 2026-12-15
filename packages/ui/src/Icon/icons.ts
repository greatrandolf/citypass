import type { AndroidSymbol } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';

/** App icon names mapped to an SF Symbol (iOS) and a Material Symbol (Android and web). */
export const ICONS = {
  // Navigation and controls
  'arrow-back': { ios: 'chevron.left', material: 'arrow_back' },
  'chevron-right': { ios: 'chevron.right', material: 'chevron_right' },
  close: { ios: 'xmark', material: 'close' },
  check: { ios: 'checkmark', material: 'check' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', material: 'logout' },
  settings: { ios: 'gearshape', material: 'settings' },
  backspace: { ios: 'delete.left', material: 'backspace' },
  key: { ios: 'key', material: 'key' },
  apps: { ios: 'square.grid.2x2', material: 'apps' },
  'phonelink-erase': { ios: 'iphone.slash', material: 'phonelink_erase' },
  lock: { ios: 'lock', material: 'lock' },
  visibility: { ios: 'eye', material: 'visibility' },
  'visibility-off': { ios: 'eye.slash', material: 'visibility_off' },
  person: { ios: 'person', material: 'person' },
  'account-circle': { ios: 'person.crop.circle', material: 'account_circle' },
  menu: { ios: 'line.3.horizontal', material: 'menu' },
  // Street Sweepers
  star: { ios: 'star.fill', material: 'star' },
  'star-outline': { ios: 'star', material: 'star_outline' },
  'my-location': { ios: 'location.fill', material: 'my_location' },
  'location-off': { ios: 'location.slash', material: 'location_off' },
  'cloud-off': { ios: 'icloud.slash', material: 'cloud_off' },
  route: { ios: 'map', material: 'route' },
  refresh: { ios: 'arrow.clockwise', material: 'refresh' },
  // Messages
  error: { ios: 'exclamationmark.circle', material: 'error' },
  'check-circle': { ios: 'checkmark.circle', material: 'check_circle' },
  'circle-outline': { ios: 'circle', material: 'radio_button_unchecked' },
  info: { ios: 'info.circle', material: 'info' },
  warning: { ios: 'exclamationmark.triangle', material: 'warning' },
  // Scanner
  'qr-code-scanner': { ios: 'qrcode.viewfinder', material: 'qr_code_scanner' },
  'fact-check': { ios: 'checklist', material: 'fact_check' },
  'flashlight-on': { ios: 'flashlight.on.fill', material: 'flashlight_on' },
  'flashlight-off': { ios: 'flashlight.off.fill', material: 'flashlight_off' },
  camera: { ios: 'camera', material: 'photo_camera' },
  'camera-off': { ios: 'video.slash', material: 'videocam_off' },
  // Scan results
  verified: { ios: 'checkmark.seal.fill', material: 'verified' },
  schedule: { ios: 'clock', material: 'schedule' },
  'gpp-bad': { ios: 'xmark.shield', material: 'gpp_bad' },
  'sync-problem': { ios: 'exclamationmark.arrow.triangle.2.circlepath', material: 'sync_problem' },
  block: { ios: 'nosign', material: 'block' },
  'no-accounts': { ios: 'person.crop.circle.badge.xmark', material: 'no_accounts' },
  badge: { ios: 'person.text.rectangle', material: 'badge' },
  // Scan actions
  'task-alt': { ios: 'checkmark.circle', material: 'task_alt' },
  'notification-important': { ios: 'bell.badge', material: 'notification_important' },
  report: { ios: 'exclamationmark.octagon', material: 'report' },
  photo: { ios: 'photo', material: 'photo' },
  // CI Location (ci-location-verification)
  'where-to-vote': { ios: 'mappin.and.ellipse', material: 'where_to_vote' },
  'open-in-new': { ios: 'arrow.up.right.square', material: 'open_in_new' },
  storefront: { ios: 'storefront', material: 'storefront' },
} as const satisfies Record<string, { ios: SFSymbol; material: AndroidSymbol }>;

export type IconName = keyof typeof ICONS;
