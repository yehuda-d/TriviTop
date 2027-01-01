const express = require('express');
const pool = require('./db');
const { rateLimit } = require('./rateLimit');

const app = express();
app.use(express.json());

// Bearer-token API without cookies, so a wildcard origin is safe (needed for the web build / dev tools).
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

// UptimeRobot pings /health every few minutes to keep Render awake. It must not query the
// database: otherwise Neon never reaches its 5-minute idle suspend and the compute runs 24/7.
app.get('/health', (req, res) => res.json({ ok: true }));

// Manual database check (not monitored).
app.get('/health/db', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: true });
  } catch (err) {
    res.status(503).json({ ok: false, db: false });
  }
});

// Rate limits (429 {error:'rate_limited'}). Generous for real players, tight enough to stop floods
// that would spam guest accounts / reports or burn Neon compute. Per-IP limits are loose because
// mobile carriers put many players behind one address (CGNAT).
// Google's rewarded-ad callback (/api/ads/ssv) comes from a few Google addresses for all players, so an
// IP or "per player" limit would refuse rewards for ads already watched. Question images carry no token,
// so the per-player limit would count every player behind one carrier address together.
const MINUTE = 60_000;
const isAdCallback = (req) => req.path === '/ads/ssv';
const hasNoPlayer = (req) => isAdCallback(req) || req.path.startsWith('/images/');
app.use('/api', rateLimit({ windowMs: MINUTE, max: 1000, skip: isAdCallback }));            // per IP, everything
app.use('/api', rateLimit({ windowMs: MINUTE, max: 120, key: 'token', skip: hasNoPlayer })); // per player, everything
app.use('/api/auth/guest', rateLimit({ windowMs: 10 * MINUTE, max: 200 })); // new accounts per IP (CGNAT: many installs share one)
app.use(['/api/feedback', '/api/questions'], rateLimit({ windowMs: 60 * MINUTE, max: 20, key: 'token' })); // feedback + reports

app.use('/', require('./routes/assetlinks'));
app.use('/', require('./routes/adsTxt').router);
app.use('/invite', require('./routes/invite'));
app.use('/', require('./routes/legal'));
app.use('/play', require('./routes/play').createPlayRouter({
  dir: require('path').join(__dirname, '..', 'public', 'play'),
  canonicalHost: process.env.PLAY_HOST || 'trivitop.com',
}));
app.use('/', require('./routes/site'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', require('./routes/me'));
app.use('/api/topics', require('./routes/topics'));

app.use('/api/path', require('./routes/path'));

app.use('/api/quiz', require('./routes/quiz'));
app.use('/api/quiz', require('./routes/quizHelpers'));
app.use('/api/store', require('./routes/store'));
app.use('/api/wheel', require('./routes/wheel'));
app.use('/api/daily', require('./routes/daily'));
app.use('/api/ads', require('./routes/ads'));
app.use('/api/images', require('./routes/images'));
app.use('/api/questions', require('./routes/questions'));
app.use('/api/leaderboard', require('./routes/leaderboard'));
app.use('/api/coins', require('./routes/coins'));
app.use('/api/achievements', require('./routes/achievements'));
app.use('/api/duel', require('./routes/duel'));
app.use('/api/feedback', require('./routes/feedback'));
app.use('/api/app', require('./routes/app'));

// Unexpected errors go to Sentry (when configured), then to the handler below.
if (process.env.SENTRY_DSN) require('@sentry/node').setupExpressErrorHandler(app);

// Unexpected errors: log them (Render logs) and answer JSON instead of Express's HTML page.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'server_error' });
});

module.exports = app;
