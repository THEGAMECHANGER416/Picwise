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
    // Unistyles (Metro integration, no Babel plugin): useVariants returns the
    // variant-applied stylesheet; calling it as a statement silently does nothing.
    'no-restricted-syntax': [
      'error',
      {
        selector:
          "ExpressionStatement > CallExpression[callee.property.name='useVariants']",
        message:
          'Use the return value: `const styled = styles.useVariants({...})`, then read styles from `styled`.',
      },
    ],
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'lucide-react-native',
            message:
              'Bundles every icon. Add the icon to src/components/icons.ts and import from there.',
            allowTypeImports: true,
          },
        ],
      },
    ],
  },
  ignorePatterns: ['android/', 'ios/', 'coverage/', 'node_modules/'],
};
