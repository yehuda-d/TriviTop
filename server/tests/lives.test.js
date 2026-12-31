const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { starsForMistakes } = require('../src/services/rewards');

let user, auth, levels, rid = 0;
const reqId = () => `revive-${++rid}-${Date.now()}`;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 100 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  await seedQuestions('history', 1, 50);
  await seedQuestions('history', 2, 40);
  await seedQuestions('history', 3, 40);
  levels = (await pool.query('SELECT id FROM path_levels ORDER BY world, idx')).rows.map(r => r.id);
});
afterAll(closeDb);

const correctAnswer = async (qid) => (await pool.query('SELECT correct_answer FROM questions WHERE id = $1', [qid])).rows[0].correct_answer;
const start = (body) => request(app).post('/api/quiz/start').set(auth).send(body);
const answer = (sid, qid, a) => request(app).post(`/api/quiz/${sid}/answer`).set(auth).send({ questionId: qid, answer: a });
const finish = (sid) => request(app).post(`/api/quiz/${sid}/finish`).set(auth);
const diamonds = async () => (await pool.query('SELECT diamonds FROM users WHERE id = $1', [user.id])).rows[0].diamonds;

// answers: array of booleans (true = correct, false = wrong)
async function play(body, pattern) {
  const { body: s } = await start(body);
  const results = [];
  for (let i = 0; i < pattern.length; i++) {
    const q = s.questions[i];
    results.push((await answer(s.sessionId, q.id, pattern[i] ? await correctAnswer(q.id) : null)).body);
  }
  return { s, results };
}

test('starsForMistakes: 0 → 3, 1 → 2, 2+ → 1', () => {
  expect([0, 1, 2, 3].map(starsForMistakes)).toEqual([3, 2, 1, 1]);
});

test('start: 15 questions, 20 seconds, 3 lives, easy first', async () => {
  const { body } = await start({ mode: 'path', levelId: levels[0] });
  expect(body.questions).toHaveLength(15);
  expect(body.questionSeconds).toBe(20);
  expect(body.lives).toBe(3);
  const { rows } = await pool.query('SELECT id, difficulty FROM questions WHERE id = ANY($1)', [body.questions.map(q => q.id)]);
  const d = new Map(rows.map(r => [r.id, r.difficulty]));
  const diffs = body.questions.map(q => d.get(q.id));
  expect(diffs).toEqual([...diffs].sort((a, b) => a - b));
});

test('wrong answers cost lives; the third one fails the quiz and blocks further play', async () => {
  const { s, results } = await play({ mode: 'path', levelId: levels[0] }, [false, true, false, false]);
  expect(results.map(r => r.lives)).toEqual([2, 2, 1, 0]);
  expect(results[3].failed).toBe(true);
  expect((await answer(s.sessionId, s.questions[4].id, 'x')).status).toBe(400);
  const hint = await request(app).post(`/api/quiz/${s.sessionId}/hint`).set(auth)
    .send({ questionId: s.questions[4].id, payWith: 'diamonds', requestId: reqId() });
  expect(hint.status).toBe(400);
});

test('revive once with diamonds, then play continues; a second revive is refused', async () => {
  const { s } = await play({ mode: 'path', levelId: levels[0] }, [false, false, false]);
  const r = await request(app).post(`/api/quiz/${s.sessionId}/revive`).set(auth).send({ payWith: 'diamonds', requestId: reqId() });
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ lives: 1, failed: false });
  expect(await diamonds()).toBe(50);
  const next = await answer(s.sessionId, s.questions[3].id, null);
  expect(next.body).toMatchObject({ lives: 0, failed: true });
  const again = await request(app).post(`/api/quiz/${s.sessionId}/revive`).set(auth).send({ payWith: 'diamonds', requestId: reqId() });
  expect(again.status).toBe(409);
  expect(again.body.error).toBe('already_revived');
});

test('revive with a verified ad reward', async () => {
  const { s } = await play({ mode: 'path', levelId: levels[0] }, [false, false, false]);
  const { rows: [ad] } = await pool.query("INSERT INTO ad_rewards (user_id, purpose, status) VALUES ($1, 'revive', 'granted') RETURNING id", [user.id]);
  const r = await request(app).post(`/api/quiz/${s.sessionId}/revive`).set(auth).send({ payWith: 'ad', rewardId: ad.id, requestId: reqId() });
  expect(r.status).toBe(200);
  expect(await diamonds()).toBe(100);
});

test('finishing a failed path quiz gives 0 stars, no diamonds, no progress', async () => {
  const { s } = await play({ mode: 'path', levelId: levels[0] }, [true, true, false, false, false]);
  const f = await finish(s.sessionId);
  expect(f.body).toMatchObject({ failed: true, stars: 0, diamondsEarned: 0, correct: 2 });
  expect((await pool.query('SELECT count(*)::int AS n FROM user_level_progress')).rows[0].n).toBe(0);
});

test('stars come from mistakes: 1 mistake → 2 stars', async () => {
  const pattern = Array(15).fill(true); pattern[4] = false;
  const { s } = await play({ mode: 'path', levelId: levels[0] }, pattern);
  expect((await finish(s.sessionId)).body).toMatchObject({ failed: false, stars: 2, correct: 14 });
});

test('master: locked until the level is passed; 15 hard questions at 10s; first pass pays once', async () => {
  const locked = await start({ mode: 'master', levelId: levels[0] });
  expect(locked.status).toBe(403);
  expect(locked.body.error).toBe('master_locked');
  await pool.query('INSERT INTO user_level_progress (user_id, level_id, stars, best_score) VALUES ($1, $2, 1, 13)', [user.id, levels[0]]);

  const { s } = await play({ mode: 'master', levelId: levels[0] }, Array(15).fill(true));
  expect(s.questions).toHaveLength(15);
  expect(s.questionSeconds).toBe(10);
  const { rows } = await pool.query('SELECT count(*) FILTER (WHERE difficulty >= 2)::int AS hard FROM questions WHERE id = ANY($1)', [s.questions.map(q => q.id)]);
  expect(rows[0].hard).toBe(15);
  const before = await diamonds();
  const f = await finish(s.sessionId);
  expect(f.body).toMatchObject({ masterPassed: true, diamondsEarned: 25, xpEarned: 225 });
  expect(await diamonds()).toBe(before + 25);

  const path = await request(app).get('/api/path').set(auth);
  expect(path.body.levels[0].masterDone).toBe(true);

  const { s: s2 } = await play({ mode: 'master', levelId: levels[0] }, Array(15).fill(true));
  expect((await finish(s2.sessionId)).body).toMatchObject({ masterPassed: true, diamondsEarned: 0 });
});

test('nextLevelId: the following level after a pass (also after master), none after a fail', async () => {
  const { s: failedRun } = await play({ mode: 'path', levelId: levels[0] }, [false, false, false]);
  expect((await finish(failedRun.sessionId)).body.nextLevelId).toBeNull();

  const { s } = await play({ mode: 'path', levelId: levels[0] }, Array(15).fill(true));
  const f = await finish(s.sessionId);
  expect(f.body.nextLevelId).toBe(levels[1]);
  const path = await request(app).get('/api/path').set(auth);
  expect(path.body.levels.find(l => l.id === levels[1]).unlocked).toBe(true);

  const { s: m } = await play({ mode: 'master', levelId: levels[0] }, [false, false, false]);
  expect((await finish(m.sessionId)).body.nextLevelId).toBe(levels[1]);
});

test('nextLevelId is null after the last level', async () => {
  const last = levels[levels.length - 1];
  await pool.query(
    `INSERT INTO user_level_progress (user_id, level_id, stars, best_score) SELECT $1, id, 1, 13 FROM path_levels WHERE id <> $2`,
    [user.id, last]);
  const { rows: [t] } = await pool.query('SELECT t.slug FROM path_levels l JOIN topics t ON t.id = l.topic_id WHERE l.id = $1', [last]);
  if (t && t.slug !== 'history') for (const d of [1, 2, 3]) await seedQuestions(t.slug, d, 20);
  const { s } = await play({ mode: 'path', levelId: last }, Array(15).fill(true));
  expect((await finish(s.sessionId)).body.nextLevelId).toBeNull();
});

test('a rewarded-ad intent for revive is accepted', async () => {
  const res = await request(app).post('/api/ads/intent').set(auth).send({ purpose: 'revive', ref: 'x' });
  expect(res.status).toBe(201);
});

test('path and master refuse to finish before every question is answered (unless failed)', async () => {
  const before = await diamonds();
  const { s } = await play({ mode: 'path', levelId: levels[0] }, [true, true]);
  const early = await finish(s.sessionId);
  expect(early.status).toBe(400);
  expect(early.body.error).toBe('not_finished');
  expect(await diamonds()).toBe(before);
  const { rows: [p] } = await pool.query('SELECT count(*)::int AS n FROM user_level_progress WHERE user_id = $1', [user.id]);
  expect(p.n).toBe(0);

  // The same session can still be played to the end and paid normally.
  for (const q of s.questions.slice(2)) await answer(s.sessionId, q.id, await correctAnswer(q.id));
  expect((await finish(s.sessionId)).body).toMatchObject({ stars: 3, diamondsEarned: 40 });

  const { s: m } = await play({ mode: 'master', levelId: levels[0] }, []);
  const mEarly = await finish(m.sessionId);
  expect(mEarly.status).toBe(400);
  expect(mEarly.body.error).toBe('not_finished');
  const { rows: [lp] } = await pool.query('SELECT master_done FROM user_level_progress WHERE user_id = $1 AND level_id = $2', [user.id, levels[0]]);
  expect(lp.master_done).toBe(false);
});
