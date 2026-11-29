module.exports = {
  root: true,
  extends: '@react-native',
  plugins: ['simple-import-sort'],
  rules: {
    'simple-import-sort/imports': [
      'error',
      {
        groups: [
          // Side-effect imports
          ['^\\u0000'],
          // React, then other packages
          ['^react$', '^react-native$', '^@?\\w'],
          // Internal alias
          ['^@/'],
          // Relative
          ['^\\.'],
        ],
      },
    ],
    'simple-import-sort/exports': 'error',
    'react-native/no-inline-styles': 'error',
    'no-console': ['warn', { allow: ['warn', 'error'] }],
  },
  ignorePatterns: ['android/', 'ios/', 'coverage/', 'node_modules/'],
};
