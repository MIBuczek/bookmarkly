const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  passWithNoTests: true,
  moduleNameMapper: {
    ...expoPreset.moduleNameMapper,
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
