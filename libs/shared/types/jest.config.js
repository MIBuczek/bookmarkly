module.exports = {
  displayName: 'types',
  preset: '../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/**/*.type.ts', '!src/**/index.ts'],
  coverageReporters: ['text-summary', 'json', 'json-summary', 'lcov'],
  coverageDirectory: '../../../coverage/libs/shared/types',
};
