// Sentry's serializer gives each bundle and source map a Debug ID, so production stack traces can be symbolicated.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
