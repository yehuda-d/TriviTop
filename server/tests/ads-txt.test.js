// ads.txt (AdSense, for the website) and app-ads.txt (AdMob, for the Android app) tell ad buyers which
// publisher account may sell ads for trivitop.com. Google looks for them at the domain root.
const request = require('supertest');
const app = require('../src/app');

const LINE = 'google.com, pub-3992304788759120, DIRECT, f08c47fec0942fa0';

test.each(['/ads.txt', '/app-ads.txt'])('%s names the TriviTop publisher account as plain text', async (path) => {
  const res = await request(app).get(path);
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toMatch(/^text\/plain/);
  expect(res.text.trim()).toBe(LINE);
});

test('the landing page carries the AdSense account tag', async () => {
  const res = await request(app).get('/');
  expect(res.text).toContain('<meta name="google-adsense-account" content="ca-pub-3992304788759120">');
});
