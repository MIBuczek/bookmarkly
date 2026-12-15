const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  displayName: 'ui',
  preset: 'jest-expo',
  resolver: require.resolve('react-native-worklets/jest/resolver'),
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testTimeout: 20000,
  testMatch: ['<rootDir>/src/**/*.spec.{ts,tsx}', '<rootDir>/src/**/*.test.{ts,tsx}'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|lodash-es|standard-navigation))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'html', 'json', 'node'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.spec.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/**/index.ts',
    '!src/**/*.d.ts',
  ],
  coverageReporters: ['text-summary', 'json', 'json-summary', 'lcov'],
  coverageDirectory: '../../coverage/libs/ui',
  moduleNameMapper: {
    ...expoPreset.moduleNameMapper,
    '^@reduxjs/toolkit$': '<rootDir>/../../node_modules/@reduxjs/toolkit/dist/cjs/index.js',
    '^react-redux$': '<rootDir>/../../node_modules/react-redux/dist/cjs/index.js',
    '^immer$': '<rootDir>/../../node_modules/immer/dist/cjs/index.js',
    '^@bookmarkly/shared/types$': '<rootDir>/../../libs/shared/types/src/index.ts',
    '^@bookmarkly/shared/utils$': '<rootDir>/../../libs/shared/utils/src/index.ts',
    '^@bookmarkly/data-access$': '<rootDir>/../../libs/data-access/src/index.ts',
    '^@bookmarkly/ui$': '<rootDir>/src/index.ts',
  },
};
