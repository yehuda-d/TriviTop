const express = require('express');
const request = require('supertest');
const { rateLimit, clientIp } = require('../src/rateLimit');

function appWith(limiter) {
  const app = express();
  app.use(limiter);
  app.get('/x', (req, res) => res.json({ ok: true }));
  return app;
}

describe('rateLimit', () => {
  it('allows up to max requests per window, then answers 429 with Retry-After', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 3, enabled: true }));
    for (let i = 0; i < 3; i++) await request(app).get('/x').expect(200);
    const res = await request(app).get('/x').expect(429);
    expect(res.body).toEqual({ error: 'rate_limited' });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('counts each bearer token separately', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 1, key: 'token', enabled: true }));
    await request(app).get('/x').set('Authorization', 'Bearer a').expect(200);
    await request(app).get('/x').set('Authorization', 'Bearer a').expect(429);
    await request(app).get('/x').set('Authorization', 'Bearer b').expect(200);
  });

  it('token key falls back to the IP when there is no token', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 1, key: 'token', enabled: true }));
    await request(app).get('/x').expect(200);
    await request(app).get('/x').expect(429);
  });

  it('counts each Cloudflare client IP separately', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 1, enabled: true }));
    await request(app).get('/x').set('CF-Connecting-IP', '1.1.1.1').expect(200);
    await request(app).get('/x').set('CF-Connecting-IP', '1.1.1.1').expect(429);
    await request(app).get('/x').set('CF-Connecting-IP', '2.2.2.2').expect(200);
  });

  it('starts a new window after windowMs', async () => {
    let now = 1_000_000;
    const app = appWith(rateLimit({ windowMs: 1000, max: 1, enabled: true, now: () => now }));
    await request(app).get('/x').expect(200);
    await request(app).get('/x').expect(429);
    now += 1000;
    await request(app).get('/x').expect(200);
  });

  it('is off by default under tests (NODE_ENV=test)', async () => {
    const app = appWith(rateLimit({ windowMs: 60_000, max: 1 }));
    await request(app).get('/x').expect(200);
    await request(app).get('/x').expect(200);
  });

  it('skip lets matching requests through without counting them', async () => {
    const app = express();
    app.use(rateLimit({ windowMs: 60_000, max: 1, enabled: true, skip: (req) => req.path === '/free' }));
    app.get('/x', (req, res) => res.json({ ok: true }));
    app.get('/free', (req, res) => res.json({ ok: true }));
    await request(app).get('/free').expect(200);
    await request(app).get('/free').expect(200);
    await request(app).get('/x').expect(200);
    await request(app).get('/x').expect(429);
  });

  it('clientIp prefers the Cloudflare header', () => {
    expect(clientIp({ get: () => '9.9.9.9', ip: '127.0.0.1' })).toBe('9.9.9.9');
    expect(clientIp({ get: () => undefined, ip: '127.0.0.1' })).toBe('127.0.0.1');
  });
});
