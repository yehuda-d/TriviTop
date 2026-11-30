const http = require('http');
const { io: connectClient } = require('socket.io-client');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { attachDuels } = require('../src/duel/socket');
const { DuelManager, questionPoints, refundActiveDuels } = require('../src/duel/engine');

const SETTINGS = {
  entry: 20, winCoins: 40, winDiamonds: 10, winPoints: 50, pointsPerCorrect: 5, questions: 7,
  questionMs: 600, botWaitMs: 150, mix: { 1: 100 }, inviteMs: 400, disconnectMs: 250, introMs: 20, revealMs: 20,
};
jest.setTimeout(20000);
let server, io, url, engine, sockets, botCorrect;
const fakeBot = {
  create: () => ({ nickname: 'נועה42', avatar: '🦊', xp: 10, accuracy: 0.5 }),
  plan: () => ({ correct: botCorrect, delayMs: 30 }),
};

beforeAll(async () => {
  server = http.createServer(app);
  engine = new DuelManager({ pool, loadSettings: async () => SETTINGS, bot: fakeBot, log: { error: () => {} } });
  ({ io } = attachDuels(server, engine));
  await new Promise(r => server.listen(0, r));
  url = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => { io.close(); await new Promise(r => server.close(r)); await closeDb(); });

let topicId, otherTopicId;
beforeEach(async () => {
  await resetDb();
  sockets = [];
  botCorrect = false;
  await seedQuestions('history', 1, 20);
  await seedQuestions('science', 1, 20);
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  otherTopicId = (await pool.query("SELECT id FROM topics WHERE slug = 'science'")).rows[0].id;
});
afterEach(() => { for (const s of sockets) s.disconnect(); engine.close(); });

async function player(coins = 100) {
  const { user, token } = await createUser({ diamonds: 0 });
  await pool.query('UPDATE users SET coins = $2 WHERE id = $1', [user.id, coins]);
  const socket = connectClient(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  const events = [];
  socket.onAny((event, payload) => events.push({ event, payload }));
  await new Promise((res, rej) => { socket.on('connect', res); socket.on('connect_error', rej); });
  const emit = (event, payload) => new Promise(res => socket.emit(event, payload, res));
  const next = (event, from = 0) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout waiting for ${event}`)), 15000);
    const check = () => {
      const e = events.slice(from).find(x => x.event === event);
      if (e) { clearTimeout(t); res(e.payload); } else setTimeout(check, 10);
    };
    check();
  });
  const all = (event) => events.filter(e => e.event === event).map(e => e.payload);
  return { user, socket, emit, next, all, events };
}

// Plays every question as it arrives: true = answer correctly, false = wrong, null = let it time out.
function autoplay(p, choose) {
  p.socket.on('duel:question', async ({ index, question }) => {
    const mode = choose(index);
    if (mode === null) return;
    const { rows: [q] } = await pool.query('SELECT correct_answer FROM questions WHERE id = $1', [question.id]);
    const answer = mode ? q.correct_answer : question.answers.find(a => a !== q.correct_answer);
    p.socket.emit('duel:answer', { index, answer }, () => {});
  });
}
const balance = async (id) => (await pool.query('SELECT coins, diamonds, xp FROM users WHERE id = $1', [id])).rows[0];

test('questionPoints: 10 + seconds left, last question double', () => {
  expect(questionPoints(true, 2500, 15000, false)).toBe(22);
  expect(questionPoints(true, 2500, 15000, true)).toBe(44);
  expect(questionPoints(false, 100, 15000, false)).toBe(0);
});

test('two players on the same topic are matched; the winner takes the pot', async () => {
  const a = await player();
  const b = await player();
  autoplay(a, () => true);
  autoplay(b, () => false);
  expect(await a.emit('duel:find', { topicId })).toEqual({ ok: true, searching: true });
  expect(await b.emit('duel:find', { topicId })).toEqual({ ok: true, matched: true });
  const startA = await a.next('duel:start');
  expect(startA).toMatchObject({ total: 7, reverse: false, topic: { id: topicId }, user: { coins: 80 } });
  expect(startA.opponent.nickname).toBe('בודק');
  const endA = await a.next('duel:end');
  const endB = await b.next('duel:end');
  expect(endA).toMatchObject({ outcome: 'win', coinsEarned: 40, diamondsEarned: 10, pointsEarned: 7 * 5 + 50 });
  expect(endB).toMatchObject({ outcome: 'lose', coinsEarned: 0, pointsEarned: 0 });
  expect(endA.scores.you).toBeGreaterThan(70);
  expect(await balance(a.user.id)).toMatchObject({ coins: 120, diamonds: 10, xp: 85 });
  expect(await balance(b.user.id)).toMatchObject({ coins: 80 });
  expect(a.all('duel:question')).toHaveLength(7);
  expect(a.all('duel:question')[0].question).not.toHaveProperty('correct_answer');
  const { rows: [d] } = await pool.query('SELECT status, winner, reason FROM duels');
  expect(d).toEqual({ status: 'finished', winner: a.user.id, reason: 'completed' });
});

test('different topics are not matched; each gets a bot after the wait', async () => {
  const a = await player();
  const b = await player();
  await a.emit('duel:find', { topicId });
  await b.emit('duel:find', { topicId: otherTopicId });
  const [sa, sb] = await Promise.all([a.next('duel:start'), b.next('duel:start')]);
  expect(sa.opponent.nickname).toBe('נועה42');
  expect(sb.opponent.nickname).toBe('נועה42');
  expect(sa.topic.id).toBe(topicId);
  expect(sb.topic.id).toBe(otherTopicId);
});

test('versus a bot: the bot answers, scores show, and only the human is paid', async () => {
  botCorrect = true;
  const a = await player();
  autoplay(a, () => null);
  await a.emit('duel:find', { topicId });
  const end = await a.next('duel:end');
  expect(end.outcome).toBe('lose');
  expect(end.scores.opponent).toBeGreaterThan(0);
  expect(a.all('duel:opponentAnswered')).toHaveLength(7);
  expect((await balance(a.user.id)).coins).toBe(80);
});

test('not enough coins, or already searching', async () => {
  const poor = await player(5);
  expect(await poor.emit('duel:find', { topicId })).toEqual({ error: 'insufficient_coins' });
  const a = await player();
  await a.emit('duel:find', { topicId });
  expect(await a.emit('duel:invite', { topicId })).toEqual({ error: 'already_in_duel' });
  expect(await a.emit('duel:cancel')).toEqual({ ok: true });
  expect(await a.emit('duel:invite', { topicId })).toMatchObject({ ok: true });
});

test('cancelling a search costs nothing and no bot appears', async () => {
  const a = await player();
  await a.emit('duel:find', { topicId });
  await a.emit('duel:cancel');
  await new Promise(r => setTimeout(r, 300));
  expect(a.all('duel:start')).toHaveLength(0);
  expect((await balance(a.user.id)).coins).toBe(100);
});

test('invite: the friend joins with the code and plays on the inviter\'s topic', async () => {
  const a = await player();
  const b = await player();
  autoplay(a, () => false); // reverse mode: picking the wrong answer is the right move
  autoplay(b, () => null);
  const inv = await a.emit('duel:invite', { topicId: otherTopicId, reverse: true });
  expect(inv).toMatchObject({ ok: true, reverse: true, topic: { id: otherTopicId } });
  expect(inv.code).toMatch(/^[A-Z2-9]{6}$/);
  expect(await b.emit('duel:join', { code: inv.code.toLowerCase() })).toEqual({ ok: true, joined: true });
  const sb = await b.next('duel:start');
  expect(sb).toMatchObject({ reverse: true, topic: { id: otherTopicId } });
  const q = await b.next('duel:question');
  expect(q.question.answers).toHaveLength(2);
  expect((await a.next('duel:end')).outcome).toBe('win');
});

test('an invite expires; an expired or unknown code cannot be joined; own code is refused', async () => {
  const a = await player();
  const b = await player();
  const inv = await a.emit('duel:invite', { topicId });
  expect(await a.emit('duel:join', { code: inv.code })).toEqual({ error: 'own_invite' });
  expect(await a.next('duel:cancelled')).toEqual({ reason: 'invite_expired' });
  expect(await b.emit('duel:join', { code: inv.code })).toEqual({ error: 'invite_not_found' });
});

test('a player who disconnects for too long loses; leaving mid-game loses too', async () => {
  const a = await player();
  const b = await player();
  await a.emit('duel:find', { topicId });
  await b.emit('duel:find', { topicId });
  await a.next('duel:question');
  a.socket.disconnect();
  const end = await b.next('duel:end');
  expect(end).toMatchObject({ outcome: 'win', reason: 'opponent_left', coinsEarned: 40 });

  const c = await player();
  const d = await player();
  await c.emit('duel:find', { topicId });
  await d.emit('duel:find', { topicId });
  await c.next('duel:question');
  expect(await c.emit('duel:leave')).toEqual({ ok: true });
  expect((await c.next('duel:end')).reason).toBe('you_left');
  expect((await d.next('duel:end')).outcome).toBe('win');
});

test('reconnecting in time resumes the duel with its state', async () => {
  const a = await player();
  const b = await player();
  await a.emit('duel:find', { topicId });
  await b.emit('duel:find', { topicId });
  await a.next('duel:question');
  a.socket.disconnect();
  a.socket.connect();
  const state = await a.next('duel:state');
  expect(state).toMatchObject({ status: 'playing', total: 7, topic: { id: topicId } });
  expect(state.opponent.nickname).toBe('בודק');
});

test('a draw gives both entries back', async () => {
  const a = await player();
  const b = await player();
  autoplay(a, () => null);
  autoplay(b, () => null);
  await a.emit('duel:find', { topicId });
  await b.emit('duel:find', { topicId });
  const end = await a.next('duel:end');
  expect(end).toMatchObject({ outcome: 'draw', coinsEarned: 20 });
  expect((await balance(a.user.id)).coins).toBe(100);
  expect((await balance(b.user.id)).coins).toBe(100);
});

test('boot refunds duels interrupted by a restart', async () => {
  const { user: a } = await createUser();
  const { user: b } = await createUser();
  await pool.query('UPDATE users SET coins = 80 WHERE id = ANY($1)', [[a.id, b.id]]);
  await pool.query("INSERT INTO duels (player_a, player_b, entry, question_ids) VALUES ($1, $2, 20, '{1}')", [a.id, b.id]);
  expect(await refundActiveDuels(pool)).toBe(1);
  expect((await balance(a.id)).coins).toBe(100);
  expect((await balance(b.id)).coins).toBe(100);
  expect((await pool.query('SELECT status, reason FROM duels')).rows[0]).toEqual({ status: 'cancelled', reason: 'server_restart' });
});
