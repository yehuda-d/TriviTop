const request = require('supertest');
const app = require('../src/app');
const { closeDb } = require('./helpers/db');

afterAll(closeDb);

test('preflight allows bearer-token requests from any origin (no cookies used)', async () => {
  const res = await request(app).options('/api/me').set('Origin', 'http://localhost:8081');
  expect(res.status).toBe(204);
  expect(res.headers['access-control-allow-origin']).toBe('*');
  expect(res.headers['access-control-allow-headers']).toMatch(/Authorization/);
  expect(res.headers['access-control-allow-methods']).toMatch(/PATCH/);
});
