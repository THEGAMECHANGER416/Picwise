import { PERMISSIONS, RESULTS } from 'react-native-permissions';

import {
  photoPermissionsFor,
  resolvePhotoAccess,
} from '@/features/permissions/photoPermission';

const A = PERMISSIONS.ANDROID;
const android = (apiLevel: number) => ({ os: 'android' as const, apiLevel });

describe('photoPermissionsFor', () => {
  it('asks for images + user-selected on Android 14+', () => {
    expect(photoPermissionsFor(android(34))).toEqual([
      A.READ_MEDIA_IMAGES,
      A.READ_MEDIA_VISUAL_USER_SELECTED,
    ]);
  });

  it('asks for images only on Android 13', () => {
    expect(photoPermissionsFor(android(33))).toEqual([A.READ_MEDIA_IMAGES]);
  });

  it('falls back to storage on Android 12L and below', () => {
    expect(photoPermissionsFor(android(30))).toEqual([A.READ_EXTERNAL_STORAGE]);
  });
});

describe('resolvePhotoAccess', () => {
  it('Android 14: "Allow all" is granted', () => {
    expect(
      resolvePhotoAccess(
        {
          [A.READ_MEDIA_IMAGES]: RESULTS.GRANTED,
          [A.READ_MEDIA_VISUAL_USER_SELECTED]: RESULTS.GRANTED,
        },
        android(34),
      ),
    ).toBe('granted');
  });

  it('Android 14: "Select photos" is limited', () => {
    expect(
      resolvePhotoAccess(
        {
          [A.READ_MEDIA_IMAGES]: RESULTS.DENIED,
          [A.READ_MEDIA_VISUAL_USER_SELECTED]: RESULTS.GRANTED,
        },
        android(34),
      ),
    ).toBe('limited');
  });

  it('Android 14: limited wins over a "blocked" full-access status', () => {
    expect(
      resolvePhotoAccess(
        {
          [A.READ_MEDIA_IMAGES]: RESULTS.BLOCKED,
          [A.READ_MEDIA_VISUAL_USER_SELECTED]: RESULTS.GRANTED,
        },
        android(34),
      ),
    ).toBe('limited');
  });

  it('Android 14: "Don\'t allow" twice is blocked', () => {
    expect(
      resolvePhotoAccess(
        {
          [A.READ_MEDIA_IMAGES]: RESULTS.BLOCKED,
          [A.READ_MEDIA_VISUAL_USER_SELECTED]: RESULTS.BLOCKED,
        },
        android(34),
      ),
    ).toBe('blocked');
  });

  it('Android 13 ignores the user-selected permission', () => {
    expect(
      resolvePhotoAccess(
        {
          [A.READ_MEDIA_IMAGES]: RESULTS.DENIED,
          [A.READ_MEDIA_VISUAL_USER_SELECTED]: RESULTS.GRANTED,
        },
        android(33),
      ),
    ).toBe('denied');
  });

  it('Android 12L uses legacy storage', () => {
    expect(
      resolvePhotoAccess(
        { [A.READ_EXTERNAL_STORAGE]: RESULTS.GRANTED },
        android(32),
      ),
    ).toBe('granted');
  });

  it('iOS maps limited natively', () => {
    expect(
      resolvePhotoAccess(
        { [PERMISSIONS.IOS.PHOTO_LIBRARY]: RESULTS.LIMITED },
        { os: 'ios' },
      ),
    ).toBe('limited');
  });
});
