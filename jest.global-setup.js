// Runs once in the parent process, before workers start, so every test sees UTC.
// Weeks start on Monday in the phone's local time zone; pinning it makes dates exact.
module.exports = async () => {
  process.env.TZ = 'UTC';
};
