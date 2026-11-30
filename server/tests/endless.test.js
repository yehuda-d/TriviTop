const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { streakReward } = require('../src/services/rewards');

let user, auth, topicId;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 0 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  await seedQuestions('history', 1, 60);
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
});
afterAll(closeDb);

const start = (extra = {}) => request(app).post('/api/quiz/start').set(auth).send({ mode: 'free', topicId, difficulty: 1, ...extra });
const answer = (sid, qid, a) => request(app).post(`/api/quiz/${sid}/answer`).set(auth).send({ questionId: qid, answer: a });
const more = (sid) => request(app).post(`/api/quiz/${sid}/more`).set(auth);
const finish = (sid) => request(app).post(`/api/quiz/${sid}/finish`).set(auth);
const status = () => request(app).get('/api/quiz/free-status').set(auth);
const diamonds = async () => (await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id])).rows[0].diamonds;
const grantedAd = async (purpose = 'free_game') =>
  (await pool.query("INSERT INTO ad_rewards (user_id, purpose, status) VALUES ($1, $2, 'granted') RETURNING id", [user.id, purpose])).rows[0].id;

// pattern: booleans, true = correct; fetches more questions when needed
async function play(s, pattern) {
  const qs = [...s.questions];
  const out = [];
  for (let i = 0; i < pattern.length; i++) {
    if (i >= qs.length) qs.push(...(await more(s.sessionId)).body.questions);
    out.push((await answer(s.sessionId, qs[i].id, pattern[i] ? 'נכון' : null)).body);
  }
  return out;
}

test('streakReward: every 5th answer in a row, diamonds capped by what is left today', () => {
  const cfg = { free_streak_every: 5, free_streak_diamonds: 5, free_streak_xp: 25, free_daily_diamond_cap: 50 };
  expect(streakReward(4, 0, cfg)).toEqual({ diamonds: 0, xp: 0 });
  expect(streakReward(5, 0, cfg)).toEqual({ diamonds: 5, xp: 25 });
  expect(streakReward(10, 47, cfg)).toEqual({ diamonds: 3, xp: 25 });
  expect(streakReward(15, 50, cfg)).toEqual({ diamonds: 0, xp: 25 });
});

test('free play has no lives: mistakes never fail it, and it starts with a batch of 10', async () => {
  const { body: s } = await start();
  expect(s.lives).toBeNull();
  expect(s.endless).toBe(true);
  expect(s.questions).toHaveLength(10);
  const res = await play(s, [false, false, false, false]);
  expect(res.every(r => r.failed === false && r.lives === null)).toBe(true);
});

test('more questions: appended without repeats, only when close to the end', async () => {
  const { body: s } = await start();
  expect((await more(s.sessionId)).status).toBe(400); // 10 unanswered left
  await play(s, Array(7).fill(true));
  const m = await more(s.sessionId);
  expect(m.status).toBe(200);
  expect(m.body.questions).toHaveLength(10);
  const ids = [...s.questions, ...m.body.questions].map(q => q.id);
  expect(new Set(ids).size).toBe(20);
  // already got a batch: 13 unanswered left now
  expect((await more(s.sessionId)).status).toBe(400);
});

test('more questions on a path quiz is refused', async () => {
  const levelId = (await pool.query('SELECT id FROM path_levels ORDER BY world, idx LIMIT 1')).rows[0].id;
  const { body: s } = await request(app).post('/api/quiz/start').set(auth).send({ mode: 'path', levelId });
  expect((await more(s.sessionId)).status).toBe(400);
});

test('streak: counts correct answers in a row, resets on a mistake, rewards every 5', async () => {
  const { body: s } = await start();
  const res = await play(s, [true, true, true, true, true, false, true, true, true, true, true, true]);
  expect(res.map(r => r.streak)).toEqual([1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 6]);
  expect(res[4].reward).toEqual({ diamonds: 5, xp: 25 });
  expect(res[3].reward).toBeNull();
  expect(res[10].reward).toEqual({ diamonds: 5, xp: 25 });
  expect(await diamonds()).toBe(10);
  const f = (await finish(s.sessionId)).body;
  expect(f).toMatchObject({ mode: 'free', correct: 11, total: 12, bestStreak: 6, topicBest: 6, newRecord: true, diamondsEarned: 10, xpEarned: 50 });
});

test('a re-sent answer does not count twice', async () => {
  const { body: s } = await start();
  await answer(s.sessionId, s.questions[0].id, 'נכון');
  const again = await answer(s.sessionId, s.questions[0].id, 'נכון');
  expect(again.status).toBe(400);
  expect(again.body.streak).toBe(1);
});

test('free-play diamonds are capped at 50 a day', async () => {
  await pool.query("INSERT INTO diamond_transactions (user_id, delta, reason) VALUES ($1, 48, 'free_streak')", [user.id]);
  const { body: s } = await start();
  const res = await play(s, Array(10).fill(true));
  expect(res[4].reward).toEqual({ diamonds: 2, xp: 25 });
  expect(res[9].reward).toEqual({ diamonds: 0, xp: 25 });
});

test('personal best per topic is kept and reported', async () => {
  let { body: s } = await start();
  await play(s, [true, true, true]);
  await finish(s.sessionId);
  ({ body: s } = await start());
  await play(s, [true, true]);
  const f = (await finish(s.sessionId)).body;
  expect(f).toMatchObject({ bestStreak: 2, topicBest: 3, newRecord: false });
  expect((await status()).body.bests).toEqual({ [topicId]: 3 });
});

test('5 free games a day, then each extra game needs a verified ad', async () => {
  for (let i = 0; i < 5; i++) expect((await start()).status).toBe(201);
  expect((await status()).body).toMatchObject({ gamesToday: 5, gamesLimit: 5 });
  const blocked = await start();
  expect(blocked.status).toBe(403);
  expect(blocked.body.error).toBe('free_limit');
  expect((await start({ payWith: 'ad', rewardId: await grantedAd('hint') })).status).toBe(402);
  const rewardId = await grantedAd();
  expect((await start({ payWith: 'ad', rewardId })).status).toBe(201);
  expect((await start({ payWith: 'ad', rewardId })).status).toBe(402); // one ad, one game
});

test('free_game ads are unlimited and do not use the daily ad limit', async () => {
  await pool.query(`INSERT INTO ad_rewards (user_id, purpose, status) SELECT $1, 'hint', 'consumed' FROM generate_series(1, 20)`, [user.id]);
  const intent = (purpose) => request(app).post('/api/ads/intent').set(auth).send({ purpose });
  expect((await intent('hint')).status).toBe(429);
  const fg = await intent('free_game');
  expect(fg.status).toBe(201);
  await pool.query(`INSERT INTO ad_rewards (user_id, purpose, status) SELECT $1, 'free_game', 'consumed' FROM generate_series(1, 50)`, [user.id]);
  expect((await intent('free_game')).status).toBe(201);
});

test('SSV grants a free_game reward even past the daily ad limit', async () => {
  const { grantReward } = require('../src/services/adRewards');
  await pool.query(`INSERT INTO ad_rewards (user_id, purpose, status) SELECT $1, 'hint', 'consumed' FROM generate_series(1, 20)`, [user.id]);
  const { rows: [r] } = await pool.query("INSERT INTO ad_rewards (user_id, purpose) VALUES ($1, 'free_game') RETURNING id", [user.id]);
  const client = await pool.connect();
  try { expect(await grantReward(client, r.id, 'tx-free-1', 20)).toBe(true); } finally { client.release(); }
});
