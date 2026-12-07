// Loaded before anything else (see index.js) so Sentry can instrument Express, http and pg.
// Off unless SENTRY_DSN is set (Render env); tests never set it.
const Sentry = require('@sentry/node');

const dsn = process.env.SENTRY_DSN;
if (dsn) {
  const production = process.env.NODE_ENV === 'production' || !!process.env.RENDER;
  Sentry.init({
    dsn,
    environment: production ? 'production' : 'development',
    release: process.env.RENDER_GIT_COMMIT || undefined,
    tracesSampleRate: production ? 0.1 : 1.0,
    enableLogs: true,
    // Players are anonymous; keep their data out of Sentry (no IPs, bodies, headers or query data).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  });
}

module.exports = Sentry;
