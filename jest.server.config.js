const base = require('./jest.config.base');

module.exports = {
  ...base,
  testMatch: ['**/*.server.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/supabase/'],
  // PGlite keeps a WASM instance open; force exit after the results are in.
  forceExit: true,
};
