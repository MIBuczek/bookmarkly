const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  displayName: 'features-auth',
  preset: 'jest-expo',
  resolver: require.resolve('react-native-worklets/jest/resolver'),
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/src/**/*.spec.{ts,tsx}'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|lodash-es|standard-navigation|react-native-elements|react-native-confirmation-code-field))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'html', 'json', 'node'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.spec.{ts,tsx}', '!src/**/index.ts', '!src/**/*.d.ts'],
  coverageReporters: ['text-summary', 'json', 'json-summary', 'lcov'],
  coverageDirectory: '../../../coverage/libs/features/auth',
  moduleNameMapper: {
    ...expoPreset.moduleNameMapper,
    '^@reduxjs/toolkit$': '<rootDir>/../../../node_modules/@reduxjs/toolkit/dist/cjs/index.js',
    '^react-redux$': '<rootDir>/../../../node_modules/react-redux/dist/cjs/index.js',
    '^immer$': '<rootDir>/../../../node_modules/immer/dist/cjs/index.js',
    '^@bookmarkly/shared/types$': '<rootDir>/../../shared/types/src/index.ts',
    '^@bookmarkly/shared/utils$': '<rootDir>/../../shared/utils/src/index.ts',
    '^@bookmarkly/data-access$': '<rootDir>/../../data-access/src/index.ts',
    '^@bookmarkly/ui$': '<rootDir>/../../ui/src/index.ts',
  },
};
