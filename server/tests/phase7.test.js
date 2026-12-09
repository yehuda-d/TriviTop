const http = require('http');
const request = require('supertest');
const { io: connectClient } = require('socket.io-client');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { attachDuels } = require('../src/duel/socket');
const { DuelManager } = require('../src/duel/engine');
const push = require('../src/services/push');

jest.setTimeout(20000);

const SETTINGS = {
  entry: 20, winCoins: 40, winDiamonds: 10, winPoints: 50, pointsPerCorrect: 5, questions: 7,
  questionMs: 600, botWaitMs: 5000, mix: { 1: 100 }, inviteMs: 3000, disconnectMs: 250, introMs: 20, revealMs: 20,
};
let server, io, url, engine, sockets, pushes;

beforeAll(async () => {
  server = http.createServer(app);
  engine = new DuelManager({
    pool, loadSettings: async () => SETTINGS, log: { error: () => {} },
    push: async (userId, msg) => { pushes.push({ userId, ...msg }); return 1; },
  });
  ({ io } = attachDuels(server, engine));
  await new Promise(r => server.listen(0, r));
  url = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => { io.close(); await new Promise(r => server.close(r)); await closeDb(); });

let topicId;
beforeEach(async () => {
  await resetDb();
  sockets = [];
  pushes = [];
  await seedQuestions('history', 1, 30);
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
});
afterEach(() => { for (const s of sockets) s.disconnect(); engine.close(); });

async function user(coins = 100) {
  const u = await createUser({ diamonds: 0 });
  await pool.query('UPDATE users SET coins = $2 WHERE id = $1', [u.user.id, coins]);
  const auth = { Authorization: `Bearer ${u.token}` };
  return {
    ...u,
    get: p => request(app).get(p).set(auth),
    post: (p, body) => request(app).post(p).set(auth).send(body),
  };
}

async function connect(u) {
  const socket = connectClient(url, { auth: { token: u.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  const events = [];
  socket.onAny((event, payload) => events.push({ event, payload }));
  await new Promise((res, rej) => { socket.on('connect', res); socket.on('connect_error', rej); });
  const emit = (event, payload) => new Promise(res => socket.emit(event, payload, res));
  const next = event => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout waiting for ${event}`)), 15000);
    const check = () => {
      const e = events.find(x => x.event === event);
      if (e) { clearTimeout(t); res(e.payload); } else setTimeout(check, 10);
    };
    check();
  });
  return { socket, emit, next };
}

async function finishedDuel(a, b) {
  await pool.query(
    `INSERT INTO duels (topic_id, player_a, player_b, entry, question_ids, status, winner, finished_at)
     VALUES ($1, $2, $3, 20, '{}', 'finished', $2, now())`, [topicId, a.user.id, b.user.id]);
}

describe('achievements', () => {
  test('progress comes from play; a finished one is claimed once for diamonds', async () => {
    const u = await user();
    let { body } = await u.get('/api/achievements');
    expect(body.achievements.length).toBeGreaterThanOrEqual(15);
    expect(body.unclaimed).toBe(0);
    expect((await u.post('/api/achievements/duel_1/claim')).body.error).toBe('achievement_not_done');

    // A path level answered correctly counts correct answers.
    const { body: s } = await u.post('/api/quiz/start', { mode: 'free', topicId, difficulty: 1 });
    for (const q of s.questions.slice(0, 3)) await u.post(`/api/quiz/${s.sessionId}/answer`, { questionId: q.id, answer: 'נכון' });
    expect((await pool.query('SELECT correct_answers FROM users WHERE id = $1', [u.user.id])).rows[0].correct_answers).toBe(3);

    const other = await user();
    await finishedDuel(u, other);
    ({ body } = await u.get('/api/achievements'));
    expect(body.achievements.find(a => a.key === 'duel_1')).toMatchObject({ done: true, claimed: false, progress: 1, goal: 1 });
    expect(body.achievements.find(a => a.key === 'correct_100')).toMatchObject({ done: false, progress: 3 });
    expect(body.unclaimed).toBe(1);

    const claim = await u.post('/api/achievements/duel_1/claim');
    expect(claim.status).toBe(200);
    expect(claim.body).toMatchObject({ diamonds: 10, user: { diamonds: 10 } });
    expect((await u.post('/api/achievements/duel_1/claim')).status).toBe(409);
    expect((await u.post('/api/achievements/nope/claim')).status).toBe(404);
    ({ body } = await u.get('/api/achievements'));
    expect(body.achievements.find(a => a.key === 'duel_1').claimed).toBe(true);
    expect(body.unclaimed).toBe(0);
  });
});

describe('feedback', () => {
  test('saved with limits', async () => {
    const u = await user();
    expect((await u.post('/api/feedback', { message: ' ' })).status).toBe(400);
    expect((await u.post('/api/feedback', { message: 'x'.repeat(2001) })).status).toBe(400);
    const ok = await u.post('/api/feedback', { message: 'אחלה משחק', appVersion: '1.0.0 (6)', device: 'Mi 11 Lite' });
    expect(ok.status).toBe(201);
    const { rows: [f] } = await pool.query('SELECT * FROM feedback');
    expect(f).toMatchObject({ user_id: u.user.id, message: 'אחלה משחק', app_version: '1.0.0 (6)', device: 'Mi 11 Lite' });
    for (let i = 0; i < 4; i++) await u.post('/api/feedback', { message: `עוד ${i}` });
    expect((await u.post('/api/feedback', { message: 'שישי' })).status).toBe(429);
  });
});

describe('push tokens and duel invites', () => {
  test('a device token is saved and moves to the last user', async () => {
    const a = await user();
    const b = await user();
    const token = 'ExponentPushToken[abcDEF123]';
    expect((await a.post('/api/me/push-token', { token: 'bad' })).status).toBe(400);
    expect((await a.post('/api/me/push-token', { token })).status).toBe(204);
    expect((await b.post('/api/me/push-token', { token })).status).toBe(204);
    const { rows } = await pool.query('SELECT user_id FROM push_tokens');
    expect(rows).toEqual([{ user_id: b.user.id }]);
    // Someone else's token stays; the owner can remove it.
    await request(app).delete('/api/me/push-token').set({ Authorization: `Bearer ${a.token}` }).send({ token });
    expect((await pool.query('SELECT count(*)::int AS n FROM push_tokens')).rows[0].n).toBe(1);
    await request(app).delete('/api/me/push-token').set({ Authorization: `Bearer ${b.token}` }).send({ token });
    expect((await pool.query('SELECT count(*)::int AS n FROM push_tokens')).rows[0].n).toBe(0);
  });

  test('recent opponents list humans with the head-to-head record', async () => {
    const a = await user();
    const b = await user();
    await finishedDuel(a, b);
    await finishedDuel(a, b);
    await pool.query("INSERT INTO push_tokens (token, user_id) VALUES ('ExponentPushToken[x]', $1)", [b.user.id]);
    const { body } = await a.get('/api/duel/recent');
    expect(body.opponents).toEqual([{ id: b.user.id, nickname: 'בודק', avatar: '🦁', wins: 2, losses: 0, reachable: true }]);
    expect((await b.get('/api/duel/recent')).body.opponents[0]).toMatchObject({ id: a.user.id, wins: 0, losses: 2, reachable: false });
  });

  test('invite by push goes only to a past opponent, rate limited; the push opens the room', async () => {
    const a = await user();
    const b = await user();
    const stranger = await user();
    const sa = await connect(a);
    expect(await sa.emit('duel:invite', { topicId, notify: stranger.user.id })).toEqual({ error: 'not_an_opponent' });
    expect(await sa.emit('duel:invite', { topicId, notify: a.user.id })).toEqual({ error: 'invalid_request' });

    await finishedDuel(a, b);
    const r = await sa.emit('duel:invite', { topicId, notify: b.user.id });
    expect(r).toMatchObject({ ok: true, notified: true });
    expect(pushes).toEqual([expect.objectContaining({
      userId: b.user.id, channelId: 'duels', data: { url: `trivitop://invite/${r.code}` },
    })]);
    expect(pushes[0].body).toContain('בודק');

    // The friend taps the push and joins.
    const sb = await connect(b);
    expect(await sb.emit('duel:join', { code: r.code })).toEqual({ ok: true, joined: true });
    await sa.next('duel:start');

    // Same pair again within two minutes: limited.
    await sa.emit('duel:leave');
    await sb.emit('duel:leave');
    await new Promise(res => setTimeout(res, 100));
    expect(await sa.emit('duel:invite', { topicId, notify: b.user.id })).toEqual({ error: 'notify_limit' });
  });

  test('duel end tells a human who the opponent was, so they can be invited again', async () => {
    const a = await user();
    const b = await user();
    const sa = await connect(a);
    const sb = await connect(b);
    const { code } = await sa.emit('duel:invite', { topicId });
    await sb.emit('duel:join', { code });
    await sa.next('duel:start');
    await sb.emit('duel:leave');
    const end = await sa.next('duel:end');
    expect(end.opponentId).toBe(b.user.id);
  });
});

describe('push service', () => {
  test('sends to every device and forgets uninstalled ones', async () => {
    const u = await user();
    await pool.query("INSERT INTO push_tokens (token, user_id) VALUES ('ExponentPushToken[a]', $1), ('ExponentPushToken[b]', $1)", [u.user.id]);
    let sent;
    push.setTransport(async (messages) => {
      sent = messages;
      return [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }];
    });
    expect(await push.sendPush(u.user.id, { title: 't', body: 'b', data: { url: 'x' } })).toBe(1);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ title: 't', body: 'b', channelId: 'default' });
    const { rows } = await pool.query('SELECT token FROM push_tokens');
    expect(rows).toEqual([{ token: 'ExponentPushToken[a]' }]);
  });
});

describe('app links', () => {
  test('assetlinks.json lists the app and its signing keys', async () => {
    const res = await request(app).get('/.well-known/assetlinks.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body[0].target).toMatchObject({ namespace: 'android_app', package_name: 'com.trivitop.app' });
    expect(res.body[0].target.sha256_cert_fingerprints.length).toBeGreaterThanOrEqual(2);
  });
});
