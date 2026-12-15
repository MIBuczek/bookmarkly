import nx from '@nx/eslint-plugin';
import baseConfig from '../../../eslint.config.js';

export default [
  ...baseConfig,
  {
    files: ['**/*.json'],
    plugins: {
      '@nx': nx,
    },
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          ignoredFiles: ['{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}'],
          ignoredDependencies: [
            '@bookmarkly/shared/types',
            '@bookmarkly/shared/utils',
            '@reduxjs/toolkit',
            '@testing-library/react-native',
            'jest-expo',
            'react-native-gesture-handler',
            'react-native-reanimated',
            'react-native-worklets',
            'react-redux',
            'react-test-renderer',
          ],
        },
      ],
    },
    languageOptions: {
      parser: await import('jsonc-eslint-parser'),
    },
  },
];
