const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { shouldShowInterstitial } = require('../src/services/interstitial');
const { DEFAULTS: cfg } = require('../src/config');

const now = new Date('2026-11-28T12:00:00Z');
const base = { noAds: false, completedLevels: 5, quizzesSinceAd: 3, lastInterstitialAt: null };

test('shouldShowInterstitial rules', () => {
  expect(shouldShowInterstitial(base, cfg, now)).toBe(true);
  expect(shouldShowInterstitial({ ...base, noAds: true }, cfg, now)).toBe(false);
  expect(shouldShowInterstitial({ ...base, completedLevels: 4 }, cfg, now)).toBe(false);
  expect(shouldShowInterstitial({ ...base, quizzesSinceAd: 2 }, cfg, now)).toBe(false);
  expect(shouldShowInterstitial({ ...base, lastInterstitialAt: new Date(now - 200 * 1000) }, cfg, now)).toBe(false);
  expect(shouldShowInterstitial({ ...base, lastInterstitialAt: new Date(now - 301 * 1000) }, cfg, now)).toBe(true);
});

describe('finish', () => {
  let user, auth, topicId;
  beforeEach(async () => {
    await resetDb();
    const u = await createUser({ diamonds: 0 });
    user = u.user;
    auth = { Authorization: `Bearer ${u.token}` };
    await seedQuestions('history', 1, 80);
    topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  });
  afterAll(closeDb);

  const playFree = async () => {
    const { body } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId, difficulty: 1 });
    for (const q of body.questions) await request(app).post(`/api/quiz/${body.sessionId}/answer`).set(auth).send({ questionId: q.id, answer: 'נכון' });
    return (await request(app).post(`/api/quiz/${body.sessionId}/finish`).set(auth)).body;
  };

  test('after 5 completed levels, every 4th quiz shows an interstitial', async () => {
    await pool.query(
      'INSERT INTO user_level_progress (user_id, level_id, stars, best_score) SELECT $1, id, 1, 6 FROM path_levels ORDER BY id LIMIT 5', [user.id]);
    const flags = [];
    for (let i = 0; i < 5; i++) flags.push((await playFree()).interstitial);
    expect(flags).toEqual([false, false, false, true, false]);
  });

  test('new players never get interstitials', async () => {
    const flags = [];
    for (let i = 0; i < 4; i++) flags.push((await playFree()).interstitial);
    expect(flags).toEqual([false, false, false, false]);
  });

  test('double xp doubles xpEarned', async () => {
    await pool.query("UPDATE users SET double_xp_until = now() + interval '1 hour' WHERE id = $1", [user.id]);
    expect((await playFree()).xpEarned).toBe(100); // 10 in a row = 2 streak rewards of 25, doubled
  });
});
