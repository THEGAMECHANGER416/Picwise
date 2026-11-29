/* global jest */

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
