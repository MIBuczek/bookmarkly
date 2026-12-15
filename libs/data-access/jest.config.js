module.exports = {
  displayName: 'data-access',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/**/index.ts', '!src/**/mocks/**'],
  coverageReporters: ['text-summary', 'json', 'json-summary', 'lcov'],
  coverageDirectory: '../../coverage/libs/data-access',
};
