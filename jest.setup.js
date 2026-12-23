/* global jest, globalThis */

// Gesture Handler native stubs.
require('react-native-gesture-handler/jestSetup');

// Unistyles: mocks Nitro + the runtime; themes register via StyleSheet.configure.
require('react-native-unistyles/mocks');
require('./src/theme/unistyles');

jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('react-native-permissions', () =>
  require('react-native-permissions/mock'),
);

jest.mock('react-native-haptic-feedback', () => ({
  __esModule: true,
  default: { trigger: jest.fn(), setEnabled: jest.fn() },
}));

// react-native-mmkv switches to an in-memory store automatically under Jest.

// Picwise's own TurboModules (src/native/specs). Tests override per case.
jest.mock('./src/native/specs/NativeAppInfo', () => ({
  __esModule: true,
  default: {
    getConstants: () => ({
      versionName: '0.0.1',
      versionCode: 1,
      isDebug: true,
      cpuMaxFrequencies: [],
    }),
  },
}));

jest.mock('./src/native/specs/NativeMediaLibrary', () => ({
  __esModule: true,
  default: {
    getPhotos: jest.fn(async () => ({
      items: [
        {
          id: '1',
          uri: 'content://media/external/images/media/1',
          width: 4000,
          height: 3000,
          sizeBytes: 2_500_000,
          takenAt: 1_700_000_000_000,
          mimeType: 'image/jpeg',
          bucket: 'Camera',
          name: 'IMG_0001.jpg',
        },
      ],
      nextCursor: null,
    })),
    getLibraryStats: jest.fn(async () => ({ count: 1, totalBytes: 2_500_000 })),
    getMonthSummaries: jest.fn(async () => [
      { month: '2023-11', count: 1, totalBytes: 2_500_000 },
    ]),
    getPhotosInRange: jest.fn(async () => ({ items: [], nextCursor: null })),
    filterExistingPhotos: jest.fn(async ids => ids),
    trashPhotos: jest.fn(async () => true),
    deletePhotos: jest.fn(async () => true),
    onLibraryChanged: jest.fn(() => ({ remove: jest.fn() })),
    exportPhotoForAnalysis: jest.fn(
      async id => `/data/cache/analysis/photo-${id}.jpg`,
    ),
    deleteAnalysisFile: jest.fn(async () => undefined),
  },
}));

jest.mock('./src/native/specs/NativeModelStore', () => ({
  __esModule: true,
  default: {
    getStatus: jest.fn(async () => ({
      state: 'absent',
      downloadedBytes: 0,
      totalBytes: 1_302_661_472,
      errorCode: null,
      waitingForNetwork: false,
      directory: null,
    })),
    startDownload: jest.fn(async () => undefined),
    cancelDownload: jest.fn(async () => undefined),
    deleteModel: jest.fn(async () => undefined),
    isActiveNetworkMetered: jest.fn(async () => false),
  },
}));

jest.mock('./src/native/specs/NativeScanService', () => ({
  __esModule: true,
  default: {
    startService: jest.fn(async () => true),
    updateProgress: jest.fn(),
    stopService: jest.fn(),
    startKeepAlive: jest.fn(),
    stopKeepAlive: jest.fn(),
    getPowerState: jest.fn(async () => ({
      batteryLevel: 80,
      charging: false,
      powerSave: false,
    })),
    onPauseRequested: jest.fn(() => ({ remove: jest.fn() })),
    onPowerStateChanged: jest.fn(() => ({ remove: jest.fn() })),
    onServiceStopped: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

// llama.rn is native-only (JSI). Tests configure initLlama per case.
jest.mock('llama.rn', () => ({
  __esModule: true,
  initLlama: jest.fn(),
}));

// The RN runtime provides requestIdleCallback; Jest's environment does not.
if (typeof globalThis.requestIdleCallback !== 'function') {
  globalThis.requestIdleCallback = callback =>
    setTimeout(
      () => callback({ didTimeout: false, timeRemaining: () => 0 }),
      0,
    );
  globalThis.cancelIdleCallback = handle => clearTimeout(handle);
}

// FastImage (Glide) is native-only: render a plain View with the same statics.
jest.mock('@d11/react-native-fast-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const FastImage = props => React.createElement(View, props);
  FastImage.resizeMode = {
    contain: 'contain',
    cover: 'cover',
    stretch: 'stretch',
    center: 'center',
  };
  FastImage.priority = { low: 'low', normal: 'normal', high: 'high' };
  FastImage.preload = jest.fn();
  return { __esModule: true, default: FastImage };
});
