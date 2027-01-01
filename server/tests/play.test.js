const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const request = require('supertest');
const { createPlayRouter } = require('../src/routes/play');

let dir;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'play-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html>PLAY</html>');
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{"name":"t"}');
  fs.mkdirSync(path.join(dir, '_expo/static/js/web'), { recursive: true });
  fs.writeFileSync(path.join(dir, '_expo/static/js/web/entry-abc123.js'), 'console.log(1)');
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function appWith(opts) {
  const app = express();
  app.use('/play', createPlayRouter(opts));
  return app;
}

describe('/play router', () => {
  let logSpy;
  beforeEach(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterEach(() => logSpy.mockRestore());

  it('serves index.html at /play/ with no-cache', async () => {
    const res = await request(appWith({ dir })).get('/play/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('PLAY');
    expect(res.headers['cache-control']).toContain('no-cache');
  });

  it('falls back to index.html for app routes (deep link / refresh)', async () => {
    const res = await request(appWith({ dir })).get('/play/duel/room?code=ABC234');
    expect(res.status).toBe(200);
    expect(res.text).toContain('PLAY');
  });

  it('serves hashed bundles with a long immutable cache', async () => {
    const res = await request(appWith({ dir })).get('/play/_expo/static/js/web/entry-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('max-age=31536000');
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('answers 404 for a missing file instead of index.html', async () => {
    const res = await request(appWith({ dir })).get('/play/_expo/static/js/web/gone-abc.js');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('PLAY');
  });

  it('serves manifest.json with no-cache', async () => {
    const res = await request(appWith({ dir })).get('/play/manifest.json');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-cache');
  });

  it('redirects other hosts to the canonical host, keeping path and query', async () => {
    const app = appWith({ dir, canonicalHost: 'trivitop.com' });
    const res = await request(app).get('/play/path?x=1').set('Host', 'trivitop.onrender.com');
    expect(res.status).toBe(301);
    expect(res.headers.location).toBe('https://trivitop.com/play/path?x=1');
    expect((await request(app).get('/play/').set('Host', 'trivitop.com')).status).toBe(200);
    expect((await request(app).get('/play/').set('Host', 'localhost:3000')).status).toBe(200);
  });

  it('answers 404 without crashing when there is no build', async () => {
    const res = await request(appWith({ dir: path.join(dir, 'missing') })).get('/play/');
    expect(res.status).toBe(404);
  });

  it('logs the device kind for each page view', async () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
    await request(appWith({ dir })).get('/play/').set('User-Agent', iphone);
    await request(appWith({ dir })).get('/play/').set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130');
    expect(logSpy).toHaveBeenCalledWith('play_visit', 'mobile');
    expect(logSpy).toHaveBeenCalledWith('play_visit', 'desktop');
  });
});
