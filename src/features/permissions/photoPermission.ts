import { Platform } from 'react-native';
import {
  checkMultiple,
  openSettings,
  type Permission,
  PERMISSIONS,
  type PermissionStatus,
  requestMultiple,
  RESULTS,
} from 'react-native-permissions';

/**
 * - granted: full library access
 * - limited: Android 14+ / iOS "Select photos" (only user-picked items visible)
 * - denied: not granted, can still ask
 * - blocked: user declined permanently; only system Settings can grant
 * - unavailable: platform has no photo library
 */
export type PhotoAccess =
  | 'granted'
  | 'limited'
  | 'denied'
  | 'blocked'
  | 'unavailable';

export type PhotoPlatform =
  | { os: 'android'; apiLevel: number }
  | { os: 'ios' }
  | { os: 'other' };

const ANDROID = PERMISSIONS.ANDROID;

export function currentPhotoPlatform(): PhotoPlatform {
  if (Platform.OS === 'android') {
    return { os: 'android', apiLevel: Platform.Version as number };
  }
  return Platform.OS === 'ios' ? { os: 'ios' } : { os: 'other' };
}

/** Permissions to check/request on a platform. */
export function photoPermissionsFor(platform: PhotoPlatform): Permission[] {
  if (platform.os === 'ios') {
    return [PERMISSIONS.IOS.PHOTO_LIBRARY];
  }
  if (platform.os !== 'android') {
    return [];
  }
  if (platform.apiLevel >= 34) {
    // Requesting both shows Android 14's "Allow all / Select photos" sheet.
    return [ANDROID.READ_MEDIA_IMAGES, ANDROID.READ_MEDIA_VISUAL_USER_SELECTED];
  }
  if (platform.apiLevel >= 33) {
    return [ANDROID.READ_MEDIA_IMAGES];
  }
  return [ANDROID.READ_EXTERNAL_STORAGE];
}

type Statuses = Partial<Record<Permission, PermissionStatus>>;

function fromStatus(status: PermissionStatus | undefined): PhotoAccess {
  switch (status) {
    case RESULTS.GRANTED:
      return 'granted';
    case RESULTS.LIMITED:
      return 'limited';
    case RESULTS.BLOCKED:
      return 'blocked';
    case RESULTS.UNAVAILABLE:
      return 'unavailable';
    default:
      return 'denied';
  }
}

/**
 * Pure mapping from raw permission results to PhotoAccess. On Android,
 * react-native-permissions never reports "limited": partial access shows up as
 * READ_MEDIA_IMAGES not granted + READ_MEDIA_VISUAL_USER_SELECTED granted.
 */
export function resolvePhotoAccess(
  statuses: Statuses,
  platform: PhotoPlatform,
): PhotoAccess {
  if (platform.os === 'ios') {
    return fromStatus(statuses[PERMISSIONS.IOS.PHOTO_LIBRARY]);
  }
  if (platform.os !== 'android') {
    return 'unavailable';
  }

  const primary =
    platform.apiLevel >= 33
      ? ANDROID.READ_MEDIA_IMAGES
      : ANDROID.READ_EXTERNAL_STORAGE;
  const status = statuses[primary];

  if (status === RESULTS.GRANTED) {
    return 'granted';
  }
  if (
    platform.apiLevel >= 34 &&
    statuses[ANDROID.READ_MEDIA_VISUAL_USER_SELECTED] === RESULTS.GRANTED
  ) {
    return 'limited';
  }
  return fromStatus(status);
}

export async function checkPhotoAccess(): Promise<PhotoAccess> {
  const platform = currentPhotoPlatform();
  const permissions = photoPermissionsFor(platform);
  if (permissions.length === 0) {
    return 'unavailable';
  }
  return resolvePhotoAccess(await checkMultiple(permissions), platform);
}

export async function requestPhotoAccess(): Promise<PhotoAccess> {
  const platform = currentPhotoPlatform();
  const permissions = photoPermissionsFor(platform);
  if (permissions.length === 0) {
    return 'unavailable';
  }
  return resolvePhotoAccess(await requestMultiple(permissions), platform);
}

export { openSettings as openPhotoSettings };
