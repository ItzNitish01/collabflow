const nextJest = require('next/jest');

const createJestConfig = nextJest({ dir: './' });

const customJestConfig = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['<rootDir>/e2e/'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@collabflow/shared$': '<rootDir>/../../packages/shared/src/index.ts',
    '^@collabflow/validation$': '<rootDir>/../../packages/validation/src/index.ts',
    '^@collabflow/config$': '<rootDir>/../../packages/config/src/index.ts',
  },
};

module.exports = createJestConfig(customJestConfig);
