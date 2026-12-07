const { Server } = require('socket.io');
const Sentry = require('@sentry/node');
const pool = require('../db');
const { hashToken } = require('../auth');
const { getConfig } = require('../config');
const { DuelManager, DuelError } = require('./engine');

async function loadDuelSettings() {
  const c = async (k) => getConfig(k);
  return {
    entry: await c('duel_entry'), winCoins: await c('duel_win_coins'), winDiamonds: await c('duel_win_diamonds'),
    winPoints: await c('duel_win_points'), pointsPerCorrect: await c('duel_points_per_correct'),
    questions: await c('duel_questions'), questionMs: (await c('duel_question_seconds')) * 1000,
    botWaitMs: (await c('duel_bot_wait_seconds')) * 1000, mix: await c('duel_difficulty_mix'),
    inviteMs: (await c('duel_invite_minutes')) * 60000, disconnectMs: (await c('duel_disconnect_seconds')) * 1000,
    reverseQuestionMs: (await c('reverse_question_seconds')) * 1000, reverseMaxText: await c('reverse_max_text_length'),
    introMs: 3000, revealMs: 2500,
  };
}

// Socket.IO on the same HTTP server. Clients authenticate with their guest token (handshake auth).
function attachDuels(httpServer, engine = new DuelManager({ pool, loadSettings: loadDuelSettings })) {
  const io = new Server(httpServer, { cors: { origin: '*' } });
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (typeof token !== 'string') return next(new Error('unauthorized'));
      const { rows: [u] } = await pool.query('SELECT id FROM users WHERE token_hash = $1', [hashToken(token)]);
      if (!u) return next(new Error('unauthorized'));
      socket.data.userId = u.id;
      next();
    } catch (err) {
      next(err);
    }
  });
  io.on('connection', (socket) => {
    const { userId } = socket.data;
    const send = (event, payload) => socket.emit(event, payload);
    engine.connect(userId, send);
    const handle = (event, fn) => socket.on(event, async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        reply({ ok: true, ...(await fn(payload || {})) });
      } catch (err) {
        if (!(err instanceof DuelError)) { console.error(`socket ${event}`, err); Sentry.captureException(err); }
        reply({ error: err instanceof DuelError ? err.code : 'server_error' });
      }
    });
    handle('duel:find', p => engine.find(userId, p));
    handle('duel:invite', p => engine.invite(userId, p));
    handle('duel:join', p => engine.join(userId, p));
    handle('duel:cancel', () => engine.cancel(userId));
    handle('duel:leave', () => engine.leave(userId));
    handle('duel:answer', p => engine.answer(userId, p));
    socket.on('disconnect', () => engine.disconnect(userId, send));
  });
  return { io, engine };
}

module.exports = { attachDuels, loadDuelSettings };
