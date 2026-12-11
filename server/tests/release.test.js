const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser } = require('./helpers/db');
const push = require('../src/services/push');
const { announceRelease } = require('../src/services/release');

let sent;
beforeEach(async () => {
  await resetDb();
  sent = [];
  push.setTransport(async (messages) => { sent.push(...messages); return messages.map(() => ({ status: 'ok' })); });
});
afterAll(closeDb);

const token = n => `ExponentPushToken[device${n}]`;
async function device(n, build) {
  const { user } = await createUser();
  await pool.query('INSERT INTO push_tokens (token, user_id, build) VALUES ($1, $2, $3)', [token(n), user.id, build]);
}

test('GET /api/app/version tells the app the latest build and the store link', async () => {
  const res = await request(app).get('/api/app/version');
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ latest: expect.any(Number), message: expect.any(String) });
  expect(res.body.storeUrl).toContain('com.trivitop.app');
});

test('a new release is pushed once to devices on older builds (and to devices of unknown build)', async () => {
  await device(1, 6);
  await device(2, null);
  await device(3, 7);
  const release = { versionCode: 7, message: 'גרסה חדשה!' };
  expect(await announceRelease(release)).toBe(2);
  expect(sent.map(m => m.to).sort()).toEqual([token(1), token(2)]);
  expect(sent[0]).toMatchObject({ body: 'גרסה חדשה!', data: { type: 'update' } });
  // Restarting the server does not send it again.
  expect(await announceRelease(release)).toBe(0);
  expect(sent).toHaveLength(2);
});

test('the version already announced (seeded 6) sends nothing', async () => {
  await device(1, 5);
  expect(await announceRelease({ versionCode: 6, message: 'x' })).toBe(0);
  expect(sent).toHaveLength(0);
});

test('devices that uninstalled the app are forgotten', async () => {
  await device(1, 6);
  await device(2, 6);
  push.setTransport(async (messages) => messages.map(m => (m.to === token(1)
    ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok' })));
  expect(await announceRelease({ versionCode: 7, message: 'x' })).toBe(1);
  const { rows } = await pool.query('SELECT token FROM push_tokens');
  expect(rows.map(r => r.token)).toEqual([token(2)]);
});

test('the push token route stores the device build', async () => {
  const { token: t } = await createUser();
  const auth = { Authorization: `Bearer ${t}` };
  const res = await request(app).post('/api/me/push-token').set(auth).send({ token: token(9), build: 7 });
  expect(res.status).toBe(204);
  expect((await pool.query('SELECT build FROM push_tokens WHERE token = $1', [token(9)])).rows[0].build).toBe(7);
  // Older apps send no build; that still works.
  expect((await request(app).post('/api/me/push-token').set(auth).send({ token: token(8) })).status).toBe(204);
});
