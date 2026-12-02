const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const { buildPathLevels } = require('../scripts/seed-path');
const { isUnlocked } = require('../src/routes/path');

beforeEach(resetDb);
afterAll(closeDb);

const topics = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, slug: `t${i + 1}` }));

test('buildPathLevels builds 100 levels with 5 bosses, a topic on every level', () => {
  const levels = buildPathLevels(topics);
  expect(levels).toHaveLength(100);
  expect(levels.filter(l => l.is_boss)).toHaveLength(5);
  expect(levels[3].topic_id).toBe(4);
  expect(levels[0]).toMatchObject({ world: 1, idx: 1, topic_id: 1, difficulty_mix: { 1: 80, 2: 20, 3: 0 }, is_reverse: false });
  expect(levels[4].is_reverse).toBe(true);
  expect(levels[99]).toMatchObject({ world: 5, idx: 20, is_boss: true, topic_id: 20 });
});

test('isUnlocked: first level always, others need a star on the previous one', () => {
  expect(isUnlocked(1, 0)).toBe(true);
  expect(isUnlocked(2, 0)).toBe(false);
  expect(isUnlocked(2, 1)).toBe(true);
});

test('new user: only level 1 unlocked and current', async () => {
  const { token } = await createUser();
  const res = await request(app).get('/api/path').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  expect(res.body.levels).toHaveLength(100);
  expect(res.body.levels.filter(l => l.unlocked).map(l => l.idx)).toEqual([1]);
  expect(res.body.currentLevelId).toBe(res.body.levels[0].id);
  expect(res.body.levels[0].topic).toEqual({ slug: 'history', name: 'היסטוריה', icon: '🏛️' });
  expect(res.body.levels[3].topic.slug).toBe('sports'); // no mixed levels any more
});

test('a star on level 1 unlocks level 2 and makes it current', async () => {
  const { user, token } = await createUser();
  const { rows: [l1] } = await pool.query('SELECT id FROM path_levels WHERE world = 1 AND idx = 1');
  await pool.query('INSERT INTO user_level_progress (user_id, level_id, stars, best_score) VALUES ($1, $2, 1, 6)', [user.id, l1.id]);
  const res = await request(app).get('/api/path').set('Authorization', `Bearer ${token}`);
  expect(res.body.levels[1].unlocked).toBe(true);
  expect(res.body.levels[2].unlocked).toBe(false);
  expect(res.body.currentLevelId).toBe(res.body.levels[1].id);
  expect(res.body.levels[0].stars).toBe(1);
});
