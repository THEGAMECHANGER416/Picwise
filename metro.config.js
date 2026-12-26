const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const {
  wrapWithReanimatedMetroConfig,
} = require('react-native-reanimated/metro-config');
const { withUnistylesConfig } = require('react-native-unistyles/metro');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * - Reanimated: friendlier worklet error stack traces.
 * - Unistyles 3.9+: resolves `react-native` imports to Unistyles-aware
 *   components (replaces the deprecated Babel plugin).
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {};

module.exports = withUnistylesConfig(
  wrapWithReanimatedMetroConfig(
    mergeConfig(getDefaultConfig(__dirname), config),
  ),
);
