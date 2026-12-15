const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  resolver: require.resolve('react-native-worklets/jest/resolver'),
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/**/*.test.{ts,tsx}', '<rootDir>/**/*.spec.{ts,tsx}'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|lodash-es|standard-navigation))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  collectCoverageFrom: [
    '**/*.{ts,tsx}',
    '!**/__tests__/**',
    '!**/*.spec.{ts,tsx}',
    '!**/*.test.{ts,tsx}',
    '!**/.expo/**',
    '!**/expo-env.d.ts',
    '!**/nativewind-env.d.ts',
  ],
  coverageReporters: ['text-summary', 'json', 'json-summary', 'lcov'],
  coverageDirectory: '../../coverage/apps/mobile',
  moduleNameMapper: {
    ...expoPreset.moduleNameMapper,
    '^@reduxjs/toolkit$': '<rootDir>/../../node_modules/@reduxjs/toolkit/dist/cjs/index.js',
    '^react-redux$': '<rootDir>/../../node_modules/react-redux/dist/cjs/index.js',
    '^immer$': '<rootDir>/../../node_modules/immer/dist/cjs/index.js',
    '^@/(.*)$': '<rootDir>/$1',
    '^@assets/(.*)$': '<rootDir>/assets/$1',
    '^@bookmarkly/shared/types$': '<rootDir>/../../libs/shared/types/src/index.ts',
    '^@bookmarkly/shared/utils$': '<rootDir>/../../libs/shared/utils/src/index.ts',
    '^@bookmarkly/data-access$': '<rootDir>/../../libs/data-access/src/index.ts',
    '^@bookmarkly/ui$': '<rootDir>/../../libs/ui/src/index.ts',
    '^@bookmarkly/features/auth$': '<rootDir>/../../libs/features/auth/src/index.ts',
    '^@bookmarkly/features/links$': '<rootDir>/../../libs/features/links/src/index.ts',
  },
};
