const request = require('supertest');
const app = require('../src/app');

test('home page: Hebrew landing page with a Google Play button and share previews', async () => {
  const res = await request(app).get('/');
  expect(res.status).toBe(200);
  expect(res.type).toBe('text/html');
  expect(res.text).toContain('<html lang="he" dir="rtl">');
  expect(res.text).toContain('href="https://play.google.com/store/apps/details?id=com.trivitop.app"');
  expect(res.text).toContain('property="og:image"');
  expect(res.text).toContain('href="/privacy"');
  // No personal contact details on the public page.
  expect(res.text).not.toMatch(/@gmail\.com/);
});

test('landing page offers to play in the browser next to Google Play', async () => {
  const res = await request(app).get('/');
  expect(res.text).toContain('href="https://trivitop.com/play"');
  expect(res.text).toContain('שחק בדפדפן');
  expect(res.text).toContain('משחקים באייפון? שחקו ישר בדפדפן');
  expect(res.text).toContain('href="https://play.google.com/store/apps/details?id=com.trivitop.app"');
});

test('landing page images are served with a long cache', async () => {
  const res = await request(app).get('/site/screen-1.jpg');
  expect(res.status).toBe(200);
  expect(res.type).toBe('image/jpeg');
  expect(res.headers['cache-control']).toContain('max-age=604800');
  expect((await request(app).get('/site/missing.jpg')).status).toBe(404);
});
