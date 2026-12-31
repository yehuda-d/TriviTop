const crypto = require('crypto');

// In-memory fixed-window rate limiter. The server runs as a single Render instance,
// so counting in memory is enough (counts reset on restart, which is fine).

// Render sits behind Cloudflare, which always overwrites CF-Connecting-IP with the real
// client address, so it can't be spoofed. req.ip is the fallback (local runs, tests).
function clientIp(req) {
  return req.get('CF-Connecting-IP') || req.ip;
}

function tokenOf(req) {
  const match = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  return match ? crypto.createHash('sha256').update(match[1]).digest('hex') : null;
}

/**
 * @param {object} opts
 * @param {number} opts.windowMs  window length
 * @param {number} opts.max       requests allowed per key per window
 * @param {'ip'|'token'} [opts.key]  'token' counts per player (falls back to IP without a token)
 * @param {boolean} [opts.enabled]   default: off under tests, so suites that create many users aren't throttled
 * @param {(req) => boolean} [opts.skip]  requests it returns true for pass without being counted
 * @param {() => number} [opts.now]
 */
function rateLimit({ windowMs, max, key = 'ip', enabled = process.env.NODE_ENV !== 'test', skip = () => false, now = Date.now }) {
  if (!enabled) return (req, res, next) => next();
  const hits = new Map(); // key -> { count, resetAt }
  let nextSweep = now() + windowMs;

  return (req, res, next) => {
    if (skip(req)) return next();
    const t = now();
    if (t >= nextSweep) { // drop expired entries so the map doesn't grow forever
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      nextSweep = t + windowMs;
    }
    const k = (key === 'token' && tokenOf(req)) || `ip:${clientIp(req)}`;
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - t) / 1000)));
      return res.status(429).json({ error: 'rate_limited' });
    }
    next();
  };
}

module.exports = { rateLimit, clientIp };
