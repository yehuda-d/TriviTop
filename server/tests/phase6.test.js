const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const play = require('../src/services/playVerifier');

let user, auth;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 100 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  await seedQuestions('history', 1, 20);
  await seedQuestions('sports', 2, 20);
  await seedQuestions('movies', 3, 20);
});
afterAll(closeDb);

const get = (p) => request(app).get(p).set(auth);
const post = (p, body) => request(app).post(p).set(auth).send(body);
const coinsOf = async () => (await pool.query('SELECT coins, diamonds, xp, challenge_streak FROM users WHERE id = $1', [user.id])).rows[0];

async function playDaily(rightAnswers) {
  const { body: s, status } = await post('/api/quiz/start', { mode: 'daily' });
  expect(status).toBe(201);
  for (const [i, q] of s.questions.entries()) await post(`/api/quiz/${s.sessionId}/answer`, { questionId: q.id, answer: i < rightAnswers ? 'נכון' : 'לא' });
  return (await post(`/api/quiz/${s.sessionId}/finish`)).body;
}

describe('daily challenge', () => {
  test('10 mixed questions without lives, once a day', async () => {
    expect((await get('/api/quiz/daily-status')).body).toMatchObject({ played: false, streak: 0, questions: 10, pass: 7 });
    const { body: s } = await post('/api/quiz/start', { mode: 'daily' });
    expect(s.questions).toHaveLength(10);
    expect(s.lives).toBeNull();
    const topics = (await pool.query('SELECT DISTINCT topic_id FROM questions WHERE id = ANY($1)', [s.questions.map(q => q.id)])).rowCount;
    expect(topics).toBeGreaterThan(1);
    // Wrong answers never end the challenge early.
    for (const q of s.questions.slice(0, 5)) expect((await post(`/api/quiz/${s.sessionId}/answer`, { questionId: q.id, answer: 'לא' })).body.failed).toBe(false);
    expect((await post('/api/quiz/start', { mode: 'daily' })).body.error).toBe('daily_done');
    expect((await get('/api/quiz/daily-status')).body.played).toBe(true);
  });

  test('prize by score: perfect pays diamonds, coins and points', async () => {
    const before = await coinsOf();
    const r = await playDaily(10);
    expect(r.daily).toMatchObject({ tier: 'perfect', streak: 1, coinsEarned: 40, bonus: null });
    expect(r.diamondsEarned).toBe(30);
    const after = await coinsOf();
    expect(after.coins - before.coins).toBe(40);
    expect(after.diamonds - before.diamonds).toBe(30);
    expect(after.xp - before.xp).toBe(100);
  });

  test('a failed challenge pays only points and breaks the streak', async () => {
    await pool.query("UPDATE users SET challenge_streak = 4, last_challenge_pass = (now() AT TIME ZONE 'Asia/Jerusalem')::date - 1 WHERE id = $1", [user.id]);
    const r = await playDaily(3);
    expect(r.daily).toMatchObject({ tier: 'fail', streak: 0, coinsEarned: 0 });
    expect(r.xpEarned).toBe(10);
    expect((await coinsOf()).challenge_streak).toBe(0);
  });

  test('third day in a row adds the streak bonus; a gap restarts the streak', async () => {
    await pool.query("UPDATE users SET challenge_streak = 2, last_challenge_pass = (now() AT TIME ZONE 'Asia/Jerusalem')::date - 1 WHERE id = $1", [user.id]);
    const r = await playDaily(8);
    expect(r.daily).toMatchObject({ tier: 'pass', streak: 3, bonus: { diamonds: 10, coins: 20 }, coinsEarned: 40 });
    expect(r.diamondsEarned).toBe(25);

    await pool.query("DELETE FROM quiz_sessions WHERE user_id = $1", [user.id]);
    await pool.query("UPDATE users SET challenge_streak = 5, last_challenge_pass = (now() AT TIME ZONE 'Asia/Jerusalem')::date - 3 WHERE id = $1", [user.id]);
    expect((await get('/api/quiz/daily-status')).body.streak).toBe(0);
    expect((await playDaily(7)).daily.streak).toBe(1);
  });
});

describe('avatars unlock with points', () => {
  test('a locked avatar is refused until the player has enough points', async () => {
    expect((await request(app).patch('/api/me').set(auth).send({ avatar: '🐲' })).status).toBe(403);
    await pool.query('UPDATE users SET xp = 1000 WHERE id = $1', [user.id]);
    expect((await request(app).patch('/api/me').set(auth).send({ avatar: '🐲' })).body.avatar).toBe('🐲');
    expect((await request(app).patch('/api/me').set(auth).send({ avatar: '👑' })).status).toBe(403);
  });
});

describe('coin packs', () => {
  test('verified coin pack grants coins once', async () => {
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT = '{}';
    const spy = jest.spyOn(play, 'verifyProductPurchase').mockResolvedValue({ valid: true, orderId: 'GPA.1', consumed: false });
    const before = await coinsOf();
    const r = await post('/api/store/verify', { productId: 'coins_small', purchaseToken: 'tok-c1' });
    expect(r.body.granted).toBe(true);
    expect((await post('/api/store/verify', { productId: 'coins_small', purchaseToken: 'tok-c1' })).body.granted).toBe(false);
    expect((await coinsOf()).coins - before.coins).toBe(300);
    spy.mockRestore();
    delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT;
  });
});

test('saving the profile keeps the Google link flag', async () => {
  await pool.query("UPDATE users SET google_id = 'g-1' WHERE id = $1", [user.id]);
  const r = await request(app).patch('/api/me').set(auth).send({ nickname: 'שחקן טוב' });
  expect(r.body.linked).toBe(true);
});
