// Shared Jest settings. Two runs use it:
//  - unit: everything except tests that need a real Postgres (jest.unit.config.js)
//  - server: tests that run the Supabase migrations on PGlite, which needs Node's
//    --experimental-vm-modules flag (jest.server.config.js). That flag makes Jest treat
//    some React Native packages as native ES modules, so it can't be used for the rest.
module.exports = {
  preset: 'jest-expo',
  globalSetup: '<rootDir>/jest.global-setup.js',
  // Makes react-native-worklets (used by Reanimated) load its JavaScript implementation.
  resolver: require.resolve('react-native-worklets/jest/resolver'),
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
