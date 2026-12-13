const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { DuelManager } = require('../src/duel/engine');
const { pickQuestions, NotEnoughQuestionsError } = require('../src/services/questions');

const SETTINGS = {
  entry: 20, winCoins: 40, winDiamonds: 10, winPoints: 50, pointsPerCorrect: 5, questions: 7,
  questionMs: 600, botWaitMs: 5000, mix: { 1: 100 }, inviteMs: 3000, disconnectMs: 250, introMs: 20, revealMs: 20,
};

const idOf = async slug => (await pool.query('SELECT id FROM topics WHERE slug = $1', [slug])).rows[0].id;

async function user(diamonds = 0) {
  const u = await createUser({ diamonds });
  await pool.query('UPDATE users SET coins = 100 WHERE id = $1', [u.user.id]);
  const auth = { Authorization: `Bearer ${u.token}` };
  return {
    ...u,
    get: p => request(app).get(p).set(auth),
    post: (p, body) => request(app).post(p).set(auth).send(body),
  };
}

let friends;
beforeEach(async () => {
  await resetDb();
  friends = await idOf('friends');
});
afterAll(closeDb);

test('the general topic list stays without special topics, and the path never uses them', async () => {
  const res = await request(app).get('/api/topics');
  expect(res.body).toHaveLength(20);
  expect(res.body.map(t => t.slug)).not.toContain('friends');
  const { rows: [r] } = await pool.query(
    'SELECT count(*)::int AS n FROM path_levels l JOIN topics t ON t.id = l.topic_id WHERE t.is_special');
  expect(r.n).toBe(0);
});

test('special list: 12 topics, the price, and ready only once there are enough questions', async () => {
  const u = await user();
  let res = await u.get('/api/topics/special');
  expect(res.status).toBe(200);
  expect(res.body.cost).toBe(300);
  expect(res.body.topics).toHaveLength(12);
  expect(res.body.topics[0]).toEqual({ id: friends, slug: 'friends', name: 'חברים (Friends)', icon: '☕', unlocked: false, ready: false });

  await seedQuestions('friends', 1, 60);
  res = await u.get('/api/topics/special');
  expect(res.body.topics.find(t => t.slug === 'friends').ready).toBe(true);
  expect(res.body.topics.find(t => t.slug === 'nba').ready).toBe(false);
  expect((await request(app).get('/api/topics/special')).status).toBe(401);
});

test('unlocking costs diamonds once; not ready, unknown and general topics are refused', async () => {
  await seedQuestions('friends', 1, 60);
  const poor = await user(250);
  expect((await poor.post(`/api/topics/${friends}/unlock`)).body.error).toBe('insufficient_diamonds');
  expect((await pool.query('SELECT count(*)::int AS n FROM user_topics')).rows[0].n).toBe(0);

  const u = await user(400);
  const res = await u.post(`/api/topics/${friends}/unlock`);
  expect(res.status).toBe(200);
  expect(res.body.user.diamonds).toBe(100);
  expect(res.body.topic).toMatchObject({ slug: 'friends', unlocked: true });
  expect((await u.post(`/api/topics/${friends}/unlock`)).status).toBe(409);
  const { rows: [tx] } = await pool.query("SELECT delta, ref FROM diamond_transactions WHERE reason = 'topic_unlock'");
  expect(tx).toEqual({ delta: -300, ref: 'friends' });

  const rich = await user(1000);
  expect((await rich.post(`/api/topics/${await idOf('nba')}/unlock`)).body.error).toBe('topic_not_ready');
  expect((await rich.post(`/api/topics/${await idOf('history')}/unlock`)).status).toBe(404);
  expect((await rich.post('/api/topics/99999/unlock')).status).toBe(404);
  expect((await rich.post('/api/topics/abc/unlock')).status).toBe(400);
});

test('free play on a special topic needs it unlocked', async () => {
  await seedQuestions('friends', 1, 60);
  const u = await user(400);
  const start = () => u.post('/api/quiz/start', { mode: 'free', topicId: friends, difficulty: 1 });
  let res = await start();
  expect(res.status).toBe(403);
  expect(res.body.error).toBe('topic_locked');
  await u.post(`/api/topics/${friends}/unlock`);
  res = await start();
  expect(res.status).toBe(201);
});

test('mixed games (no topic) never draw special-topic questions', async () => {
  const general = await seedQuestions('history', 1, 5);
  await seedQuestions('friends', 1, 30);
  const u = await user();
  const ids = await pickQuestions(pool, { userId: u.user.id, topicId: null, difficultyMix: { 1: 100 }, count: 5 });
  expect(ids.sort()).toEqual(general.sort());
  await expect(pickQuestions(pool, { userId: u.user.id, topicId: null, difficultyMix: { 1: 100 }, count: 6 }))
    .rejects.toBeInstanceOf(NotEnoughQuestionsError);
});

describe('duels on special topics', () => {
  let engine;
  beforeEach(() => {
    engine = new DuelManager({ pool, loadSettings: async () => SETTINGS, log: { error: () => {} }, push: async () => 1 });
  });
  afterEach(() => engine.close());

  test('both players need the topic unlocked', async () => {
    await seedQuestions('friends', 1, 60);
    const a = await user(400);
    const b = await user(400);
    await expect(engine.invite(a.user.id, { topicId: friends })).rejects.toMatchObject({ code: 'topic_locked' });
    await a.post(`/api/topics/${friends}/unlock`);
    await expect(engine.invite(a.user.id, { topicId: friends, notify: b.user.id }))
      .rejects.toMatchObject({ code: 'opponent_topic_locked' });
    const { code } = await engine.invite(a.user.id, { topicId: friends });
    await expect(engine.join(b.user.id, { code })).rejects.toMatchObject({ code: 'topic_locked' });
    await b.post(`/api/topics/${friends}/unlock`);
    await engine.join(b.user.id, { code });
  });
});
