module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  // Reanimated 4 / Worklets: resolves native-only modules to their JS
  // implementations under Jest (wraps the Worklets resolver).
  resolver: 'react-native-reanimated/jest/resolver',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Its "react-native" exports are .mjs, which the RN Jest transform skips.
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  // Native-first packages ship untranspiled ESM/TS and must go through Babel.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?@?react-native.*|@react-navigation|@shopify/flash-list|lucide-react-native)/)',
  ],
};
