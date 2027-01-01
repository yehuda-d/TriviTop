const request = require('supertest');
const app = require('../src/app');
const { deviceOf, todayIL, dailyQuestion, TOPICS } = require('../src/site/landing');
const samples = require('../src/site/topicSamples.json');

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const STORE = 'href="https://play.google.com/store/apps/details?id=com.trivitop.app"';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const home = (ua) => request(app).get('/').set('User-Agent', ua);

test('home page: Hebrew landing page with share previews and no personal contact details', async () => {
  const res = await home(DESKTOP_UA);
  expect(res.status).toBe(200);
  expect(res.type).toBe('text/html');
  expect(res.text).toContain('<html lang="he" dir="rtl">');
  expect(res.text).toContain('property="og:image"');
  expect(res.text).toContain('href="/privacy"');
  expect(res.text).not.toMatch(/@gmail\.com/);
});

test('deviceOf tells iPhone/iPad, Android and everything else apart', () => {
  expect(deviceOf(IPHONE_UA)).toBe('ios');
  expect(deviceOf('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) Safari/604.1')).toBe('ios');
  expect(deviceOf(ANDROID_UA)).toBe('android');
  expect(deviceOf(DESKTOP_UA)).toBe('desktop');
  expect(deviceOf(undefined)).toBe('desktop');
});

test('iPhone visitors get only the play-in-browser button, no Google Play link', async () => {
  const res = await home(IPHONE_UA);
  expect(res.text).toContain('href="/play"');
  expect(res.text).toContain('שחק עכשיו בדפדפן');
  expect(res.text).not.toContain(STORE);
});

test('Android visitors get Google Play first and the browser as the second choice', async () => {
  const res = await home(ANDROID_UA);
  expect(res.text).toContain(STORE);
  expect(res.text).toContain('או שחק בדפדפן');
  expect(res.text.indexOf(STORE)).toBeLessThan(res.text.indexOf('href="/play"'));
});

test('desktop visitors get play-in-browser first and Google Play second', async () => {
  const res = await home(DESKTOP_UA);
  expect(res.text).toContain(STORE);
  expect(res.text.indexOf('href="/play"')).toBeLessThan(res.text.indexOf(STORE));
});

test('the page varies by device, so caches key it by User-Agent', async () => {
  const res = await home(DESKTOP_UA);
  expect(res.headers.vary).toMatch(/User-Agent/i);
});

test('todayIL is the Israel calendar date', () => {
  expect(todayIL(new Date('2026-12-31T21:59:00Z'))).toBe('2026-12-31');
  expect(todayIL(new Date('2026-12-31T22:01:00Z'))).toBe('2027-01-01');
});

test('daily question: same for everyone on a day, never repeats until the pool runs out', () => {
  expect(dailyQuestion('2027-01-01')).toEqual(dailyQuestion('2027-01-01'));
  const pool = Object.values(samples).flat().filter(q => q.explanation && !q.image).length;
  const seen = new Set();
  let prevTopic = null;
  for (let i = 0; i < pool; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    const { topic, question } = dailyQuestion(day);
    expect(question.explanation).toBeTruthy();
    expect(question.image).toBeUndefined();
    expect(topic.slug).not.toBe(prevTopic);
    prevTopic = topic.slug;
    seen.add(question.id);
  }
  expect(seen.size).toBe(pool);
});

test('home page shows today\'s question with exactly one correct answer marked', async () => {
  const { question } = dailyQuestion(todayIL());
  const res = await home(DESKTOP_UA);
  expect(res.text).toContain('שאלת היום');
  expect(res.text).toContain(esc(question.text));
  expect(res.text.match(/class="ans"/g)).toHaveLength(4);
  expect(res.text.match(/<button class="ans" data-ok>/g)).toHaveLength(1);
});

test('home page footer shows the current year and links every topic page', async () => {
  const res = await home(DESKTOP_UA);
  expect(res.text).toContain(`© ${todayIL().slice(0, 4)} טריוויטופ`);
  for (const t of TOPICS) expect(res.text).toContain(`href="/topics/${t.slug}"`);
});

test('every topic has ten curated questions with four options and a valid answer', () => {
  expect(TOPICS).toHaveLength(20);
  for (const t of TOPICS) {
    expect(samples[t.slug]).toHaveLength(10);
    for (const q of samples[t.slug]) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
      // Hebrew is stored without niqqud.
      expect(q.text + q.options.join('') + (q.explanation || '')).not.toMatch(/[\u0591-\u05C7]/);
    }
  }
});

test('topic page lists its ten questions with answers and explanations', async () => {
  const res = await request(app).get('/topics/space').set('User-Agent', DESKTOP_UA);
  expect(res.status).toBe(200);
  expect(res.type).toBe('text/html');
  expect(res.text).toContain('שאלות טריוויה על חלל');
  expect(res.text).toContain('<link rel="canonical" href="https://trivitop.com/topics/space">');
  for (const q of samples.space) {
    expect(res.text).toContain(esc(q.text));
    expect(res.text).toContain(esc(q.options[q.answer]));
    expect(res.text).toContain(esc(q.explanation));
  }
  expect(res.text.match(/<details class="q"/g)).toHaveLength(10);
  expect(res.text).toContain('href="/play"');
  expect(res.headers.vary).toMatch(/User-Agent/i);
});

test('flag topic page shows the flag pictures', async () => {
  const res = await request(app).get('/topics/flags');
  expect(res.status).toBe(200);
  expect(res.text).toContain(`src="${samples.flags[0].image}"`);
});

test('an unknown topic is a 404', async () => {
  expect((await request(app).get('/topics/nope')).status).toBe(404);
});

test('sitemap lists the home page and every topic page', async () => {
  const res = await request(app).get('/sitemap.xml');
  expect(res.status).toBe(200);
  expect(res.type).toMatch(/xml/);
  expect(res.text).toContain('<loc>https://trivitop.com/</loc>');
  for (const t of TOPICS) expect(res.text).toContain(`<loc>https://trivitop.com/topics/${t.slug}</loc>`);
});

test('robots.txt allows crawling and points to the sitemap', async () => {
  const res = await request(app).get('/robots.txt');
  expect(res.status).toBe(200);
  expect(res.type).toMatch(/text\/plain/);
  expect(res.text).toContain('Sitemap: https://trivitop.com/sitemap.xml');
});

test('landing page images are served with a long cache', async () => {
  const res = await request(app).get('/site/screen-1.jpg');
  expect(res.status).toBe(200);
  expect(res.type).toBe('image/jpeg');
  expect(res.headers['cache-control']).toContain('max-age=604800');
  expect((await request(app).get('/site/missing.jpg')).status).toBe(404);
});
