const request = require('supertest');
const app = require('../src/app');
const { resetDb, closeDb } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

test('GET /api/topics returns the 20 seeded topics in order', async () => {
  const res = await request(app).get('/api/topics');
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(20);
  expect(res.body[0]).toEqual({ id: expect.any(Number), slug: 'history', name: 'היסטוריה', icon: '🏛️' });
});
