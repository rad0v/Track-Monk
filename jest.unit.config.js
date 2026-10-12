const base = require('./jest.config.base');

module.exports = {
  ...base,
  testPathIgnorePatterns: ['/node_modules/', '/supabase/', '\.server\.test\.'],
};
