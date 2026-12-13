const request = require('supertest');
const app = require('../src/app');
const { closeDb } = require('./helpers/db');

afterAll(closeDb);

test('GET /health answers without touching the database', async () => {
  const res = await request(app).get('/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});

test('GET /health/db returns ok with db reachable', async () => {
  const res = await request(app).get('/health/db');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true, db: true });
});
