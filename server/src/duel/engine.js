const crypto = require('crypto');
const { publicUser } = require('../auth');
const { withTransaction } = require('../services/tx');
const { applyCoins, InsufficientCoinsError } = require('../services/coins');
const { applyDiamonds } = require('../services/diamonds');
const { hasTopic, topicFor } = require('../services/topics');
const { addPoints } = require('../services/points');
const { pickQuestions, presentQuestions, NotEnoughQuestionsError } = require('../services/questions');
const defaultBot = require('./bot');
const { sendPush } = require('../services/push');

class DuelError extends Error {
  constructor(code) { super(code); this.name = 'DuelError'; this.code = code; }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GRACE_MS = 400; // network slack on the answer deadline
const newCode = () => Array.from(crypto.randomBytes(6), b => CODE_CHARS[b % CODE_CHARS.length]).join('');

// 10 points for a correct answer + 1 per whole second left; the last question counts double.
function questionPoints(correct, elapsedMs, questionMs, isLast) {
  if (!correct) return 0;
  const base = 10 + Math.floor(Math.max(0, questionMs - elapsedMs) / 1000);
  return isLast ? base * 2 : base;
}

/*
 * Live head-to-head duels, kept in this process's memory (one server instance).
 * Players are addressed by user id; `send(event, payload)` is their current socket.
 * Coins are charged when a game actually starts (a cancelled search costs nothing); the duel row stays
 * 'active' until finished, so a restart can refund it (refundActiveDuels).
 */
class DuelManager {
  constructor({ pool, loadSettings, bot = defaultBot, rand = Math.random, log = console, push = sendPush }) {
    this.pool = pool;
    this.push = push;
    this.loadSettings = loadSettings;
    this.bot = bot;
    this.rand = rand;
    this.log = log;
    this.players = new Map(); // userId -> { send, connected, roomId, queueKey, disconnectTimer }
    this.queues = new Map(); // `${topicId}:${reverse}` -> [{ userId, botTimer }]
    this.rooms = new Map();
    this.codes = new Map(); // invite code -> roomId
  }

  player(userId) {
    if (!this.players.has(userId)) this.players.set(userId, { send: () => {}, connected: false, roomId: null, queueKey: null });
    return this.players.get(userId);
  }

  connect(userId, send) {
    const p = this.player(userId);
    p.send = send;
    p.connected = true;
    clearTimeout(p.disconnectTimer);
    const room = p.roomId && this.rooms.get(p.roomId);
    if (room) send('duel:state', this.snapshot(room, userId));
  }

  disconnect(userId, send) {
    const p = this.players.get(userId);
    if (!p || p.send !== send) return; // an older socket closing after a reconnect
    p.connected = false;
    if (p.queueKey) this.leaveQueue(userId);
    const room = p.roomId && this.rooms.get(p.roomId);
    if (!room) return;
    clearTimeout(p.disconnectTimer);
    p.disconnectTimer = setTimeout(() => {
      if (p.connected || p.roomId !== room.id) return;
      if (room.status === 'waiting') this.cancelRoom(room, 'invite_cancelled');
      else this.finish(room, { forfeit: userId, reason: 'opponent_left' });
    }, room.settings.disconnectMs);
  }

  busy(userId) {
    const p = this.players.get(userId);
    return !!(p && (p.roomId || p.queueKey));
  }

  async loadUser(userId) {
    const { rows: [u] } = await this.pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    return u;
  }

  async checkStart(userId, { topicId, reverse }, settings) {
    if (!Number.isInteger(topicId)) throw new DuelError('invalid_request');
    const { topic, error } = await topicFor(this.pool, userId, topicId);
    if (error) throw new DuelError(error);
    if (this.busy(userId)) throw new DuelError('already_in_duel');
    const user = await this.loadUser(userId);
    if (user.coins < settings.entry) throw new DuelError('insufficient_coins');
    return { topic, reverse: reverse === true };
  }

  // "Find opponent": same topic and mode only; a bot steps in after botWaitMs.
  async find(userId, opts) {
    const settings = await this.loadSettings();
    const { topic, reverse } = await this.checkStart(userId, opts, settings);
    if (this.busy(userId)) throw new DuelError('already_in_duel');
    const key = `${topic.id}:${reverse}`;
    const queue = this.queues.get(key) || [];
    const other = queue.find(e => e.userId !== userId);
    if (other) {
      this.leaveQueue(other.userId);
      const room = this.newRoom({ topic, reverse, settings });
      room.players = [{ userId: other.userId }, { userId }];
      this.player(userId).roomId = room.id;
      this.player(other.userId).roomId = room.id;
      this.startGame(room);
      return { matched: true };
    }
    const entry = { userId };
    entry.botTimer = setTimeout(() => this.matchBot(userId, key, topic, reverse, settings), settings.botWaitMs);
    queue.push(entry);
    this.queues.set(key, queue);
    this.player(userId).queueKey = key;
    return { searching: true };
  }

  leaveQueue(userId) {
    const p = this.players.get(userId);
    if (!p || !p.queueKey) return;
    const queue = this.queues.get(p.queueKey) || [];
    const i = queue.findIndex(e => e.userId === userId);
    if (i >= 0) { clearTimeout(queue[i].botTimer); queue.splice(i, 1); }
    if (!queue.length) this.queues.delete(p.queueKey);
    p.queueKey = null;
  }

  async matchBot(userId, key, topic, reverse, settings) {
    const p = this.players.get(userId);
    if (!p || p.queueKey !== key) return;
    this.leaveQueue(userId);
    const user = await this.loadUser(userId);
    const room = this.newRoom({ topic, reverse, settings });
    room.players = [{ userId }, { bot: this.bot.create(user, this.rand) }];
    p.roomId = room.id;
    this.startGame(room);
  }

  // "Challenge a friend": the inviter picks the topic and waits in the room (invite expires after inviteMs).
  async invite(userId, opts) {
    const settings = await this.loadSettings();
    const { topic, reverse } = await this.checkStart(userId, opts, settings);
    const notify = opts.notify === undefined || opts.notify === null ? null : opts.notify;
    if (notify !== null) await this.checkNotify(userId, notify, topic);
    if (this.busy(userId)) throw new DuelError('already_in_duel');
    const room = this.newRoom({ topic, reverse, settings });
    room.status = 'waiting';
    room.code = newCode();
    room.players = [{ userId }];
    this.codes.set(room.code, room.id);
    this.player(userId).roomId = room.id;
    room.expireTimer = setTimeout(() => this.cancelRoom(room, 'invite_expired'), settings.inviteMs);
    const notified = notify !== null ? await this.sendInvitePush(userId, notify, room) : undefined;
    return {
      code: room.code, topic: { id: topic.id, name: topic.name_he, icon: topic.icon }, reverse, expiresInMs: settings.inviteMs,
      ...(notified === undefined ? {} : { notified }),
    };
  }

  // A push invite may go only to someone the player already dueled, and not too often.
  async checkNotify(userId, toId, topic) {
    if (!Number.isInteger(toId) || toId === userId) throw new DuelError('invalid_request');
    // A special topic is played only by players who unlocked it, so there is no point inviting someone without it.
    if (topic.is_special && !(await hasTopic(this.pool, toId, topic.id))) throw new DuelError('opponent_topic_locked');
    const { rows: [r] } = await this.pool.query(
      `SELECT
         EXISTS (SELECT 1 FROM duels WHERE status = 'finished'
                 AND ((player_a = $1 AND player_b = $2) OR (player_a = $2 AND player_b = $1))) AS met,
         (SELECT count(*) FROM duel_pushes WHERE from_user = $1 AND created_at > now() - interval '1 hour')::int AS sent_hour,
         (SELECT count(*) FROM duel_pushes WHERE from_user = $1 AND to_user = $2 AND created_at > now() - interval '2 minutes')::int AS sent_pair,
         (SELECT count(*) FROM duel_pushes WHERE to_user = $2 AND created_at > now() - interval '1 hour')::int AS got_hour`,
      [userId, toId]);
    if (!r.met) throw new DuelError('not_an_opponent');
    if (r.sent_hour >= 20 || r.sent_pair >= 1 || r.got_hour >= 10) throw new DuelError('notify_limit');
  }

  async sendInvitePush(userId, toId, room) {
    await this.pool.query('INSERT INTO duel_pushes (from_user, to_user) VALUES ($1, $2)', [userId, toId]);
    const from = await this.loadUser(userId);
    const sent = await this.push(toId, {
      title: '⚔️ הזמנה לדו-קרב',
      body: `${from.nickname} מזמין/ה אותך לדו-קרב ב${room.topic.name_he} ${room.topic.icon || ''}`.trim(),
      data: { url: `trivitop://invite/${room.code}` },
      channelId: 'duels',
    });
    return sent > 0;
  }

  async join(userId, { code }) {
    const room = this.rooms.get(this.codes.get(String(code || '').toUpperCase()));
    if (!room || room.status !== 'waiting') throw new DuelError('invite_not_found');
    if (room.players[0].userId === userId) throw new DuelError('own_invite');
    if (this.busy(userId)) throw new DuelError('already_in_duel');
    const user = await this.loadUser(userId);
    if (user.coins < room.settings.entry) throw new DuelError('insufficient_coins');
    if (room.topic.is_special && !(await hasTopic(this.pool, userId, room.topic.id))) throw new DuelError('topic_locked');
    if (room.status !== 'waiting') throw new DuelError('invite_not_found');
    clearTimeout(room.expireTimer);
    this.codes.delete(room.code);
    room.status = 'starting';
    room.players.push({ userId });
    this.player(userId).roomId = room.id;
    this.startGame(room);
    return { joined: true };
  }

  cancel(userId) {
    const p = this.players.get(userId);
    if (!p) return {};
    if (p.queueKey) this.leaveQueue(userId);
    const room = p.roomId && this.rooms.get(p.roomId);
    if (room && room.status === 'waiting') this.cancelRoom(room, 'invite_cancelled');
    return {};
  }

  // Quitting a running game is a loss.
  leave(userId) {
    const p = this.players.get(userId);
    const room = p && p.roomId && this.rooms.get(p.roomId);
    if (!room) return this.cancel(userId);
    if (room.status === 'waiting') return this.cancel(userId);
    this.finish(room, { forfeit: userId, reason: 'opponent_left' });
    return {};
  }

  newRoom({ topic, reverse, settings }) {
    // Reverse duels: easy, short questions and less time (reverse_question_seconds).
    const roomSettings = reverse && settings.reverseQuestionMs ? { ...settings, questionMs: settings.reverseQuestionMs } : settings;
    const room = {
      id: crypto.randomUUID(), status: 'starting', topic, reverse, settings: roomSettings,
      players: [], questions: [], index: -1, answers: [], scores: [0, 0], timers: new Set(),
    };
    this.rooms.set(room.id, room);
    return room;
  }

  later(room, ms, fn) {
    const t = setTimeout(() => { room.timers.delete(t); fn(); }, ms);
    room.timers.add(t);
  }

  release(room) {
    for (const t of room.timers) clearTimeout(t);
    clearTimeout(room.expireTimer);
    if (room.code) this.codes.delete(room.code);
    this.rooms.delete(room.id);
    for (const pl of room.players) {
      if (pl.bot) continue;
      const p = this.players.get(pl.userId);
      if (p && p.roomId === room.id) { p.roomId = null; clearTimeout(p.disconnectTimer); }
    }
  }

  cancelRoom(room, reason) {
    if (room.status === 'finished' || room.status === 'cancelled') return;
    room.status = 'cancelled';
    this.release(room);
    for (const pl of room.players) if (!pl.bot) this.player(pl.userId).send('duel:cancelled', { reason });
  }

  // Charges the entries, picks the questions and records the duel, all in one transaction.
  async startGame(room) {
    const { settings } = room;
    const humans = room.players.filter(p => !p.bot);
    try {
      const out = await withTransaction(async (client) => {
        const ids = humans.map(p => p.userId).sort((a, b) => a - b);
        await client.query('SELECT 1 FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE', [ids]);
        for (const p of humans) {
          try {
            await applyCoins(client, p.userId, -settings.entry, 'duel_entry', room.id);
          } catch (err) {
            if (err instanceof InsufficientCoinsError) throw Object.assign(new DuelError('insufficient_coins'), { userId: p.userId });
            throw err;
          }
        }
        const picked = await pickQuestions(client, {
          userId: humans[0].userId, topicId: room.topic.id, count: settings.questions,
          ...(room.reverse
            ? { difficultyMix: { 1: 100 }, maxTextLength: settings.reverseMaxText || null, strictDifficulty: true }
            : { difficultyMix: settings.mix }),
        });
        if (humans[1]) {
          await client.query(
            `INSERT INTO user_seen_questions (user_id, question_id) SELECT $1, unnest($2::int[])
             ON CONFLICT (user_id, question_id) DO UPDATE SET seen_at = now()`, [humans[1].userId, picked]);
        }
        const { rows } = await client.query('SELECT * FROM questions WHERE id = ANY($1)', [picked]);
        const byId = new Map(rows.map(r => [r.id, r]));
        const ids7 = [...picked].sort((a, b) => byId.get(a).difficulty - byId.get(b).difficulty);
        const { questions, wrongs } = presentQuestions(rows, ids7, room.reverse);
        await client.query(
          `INSERT INTO duels (id, topic_id, reverse, invite_code, player_a, player_b, bot_name, entry, question_ids)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [room.id, room.topic.id, room.reverse, room.code || null, room.players[0].userId,
            room.players[1].userId || null, room.players[1].bot ? room.players[1].bot.nickname : null, settings.entry, ids7]);
        const { rows: users } = await client.query('SELECT * FROM users WHERE id = ANY($1)', [ids]);
        return {
          questions: ids7.map((id, i) => ({
            public: questions[i], difficulty: byId.get(id).difficulty,
            target: room.reverse ? wrongs[id] : byId.get(id).correct_answer,
          })),
          users: new Map(users.map(u => [u.id, u])),
        };
      });
      if (room.status !== 'starting') { await refundDuel(room.id); return; } // a player left during setup
      room.questions = out.questions;
      room.status = 'playing';
      for (const [i, pl] of room.players.entries()) {
        if (pl.bot) continue;
        const me = out.users.get(pl.userId);
        const opp = room.players[1 - i];
        const oppUser = opp.bot ? opp.bot : out.users.get(opp.userId);
        pl.profile = { nickname: me.nickname, avatar: me.avatar };
        this.player(pl.userId).send('duel:start', {
          duelId: room.id, topic: { id: room.topic.id, name: room.topic.name_he, icon: room.topic.icon }, reverse: room.reverse,
          total: room.questions.length, seconds: settings.questionMs / 1000, introMs: settings.introMs,
          you: { nickname: me.nickname, avatar: me.avatar },
          opponent: { nickname: oppUser.nickname, avatar: oppUser.avatar, xp: oppUser.xp },
          user: publicUser(me),
        });
      }
      this.later(room, settings.introMs, () => this.ask(room, 0));
    } catch (err) {
      const code = err instanceof DuelError ? err.code
        : err instanceof NotEnoughQuestionsError ? 'not_enough_questions' : 'server_error';
      if (!(err instanceof DuelError) && !(err instanceof NotEnoughQuestionsError)) this.log.error('duel start failed', err);
      room.status = 'cancelled';
      this.release(room);
      for (const pl of room.players) {
        if (pl.bot) continue;
        const reason = code === 'insufficient_coins' && err.userId !== pl.userId ? 'opponent_cannot_pay' : code;
        this.player(pl.userId).send('duel:cancelled', { reason });
      }
    }
  }

  ask(room, index) {
    if (room.status !== 'playing') return;
    const { settings } = room;
    room.index = index;
    room.startedAt = Date.now();
    room.answers[index] = [null, null];
    const q = room.questions[index];
    for (const pl of room.players) {
      if (!pl.bot) this.player(pl.userId).send('duel:question', { index, total: room.questions.length, question: q.public, seconds: settings.questionMs / 1000 });
    }
    const botSlot = room.players.findIndex(p => p.bot);
    if (botSlot >= 0) {
      const decision = this.bot.plan(room.players[botSlot].bot, { difficulty: q.difficulty, questionMs: settings.questionMs }, this.rand);
      const others = q.public.answers.filter(a => a !== q.target);
      const choice = decision.correct ? q.target : others[Math.floor(this.rand() * others.length)];
      this.later(room, Math.min(decision.delayMs, settings.questionMs - 50), () => this.record(room, botSlot, index, choice));
    }
    this.later(room, settings.questionMs + GRACE_MS, () => this.reveal(room, index));
  }

  answer(userId, { index, answer }) {
    const p = this.players.get(userId);
    const room = p && p.roomId && this.rooms.get(p.roomId);
    if (!room || room.status !== 'playing') throw new DuelError('not_playing');
    const slot = room.players.findIndex(pl => pl.userId === userId);
    this.record(room, slot, index, typeof answer === 'string' ? answer : null);
    return {};
  }

  record(room, slot, index, answer) {
    if (room.status !== 'playing' || index !== room.index || room.answers[index][slot]) return;
    const elapsed = Date.now() - room.startedAt;
    if (elapsed > room.settings.questionMs + GRACE_MS) return;
    const q = room.questions[index];
    const correct = answer !== null && answer === q.target;
    const points = questionPoints(correct, elapsed, room.settings.questionMs, index === room.questions.length - 1);
    room.answers[index][slot] = { answer, correct, points };
    const other = room.players[1 - slot];
    if (!other.bot) this.player(other.userId).send('duel:opponentAnswered', { index });
    if (room.answers[index].every(Boolean)) this.reveal(room, index);
  }

  reveal(room, index) {
    if (room.status !== 'playing' || room.revealed === index) return;
    room.revealed = index;
    const none = { answer: null, correct: false, points: 0 };
    const answers = room.answers[index].map(a => a || none);
    room.answers[index] = answers;
    answers.forEach((a, i) => { room.scores[i] += a.points; });
    const q = room.questions[index];
    room.players.forEach((pl, i) => {
      if (pl.bot) return;
      this.player(pl.userId).send('duel:reveal', {
        index, correctAnswer: q.target, you: answers[i], opponent: answers[1 - i],
        scores: { you: room.scores[i], opponent: room.scores[1 - i] },
      });
    });
    // Cancel the pending deadline for this question, then move on.
    for (const t of room.timers) clearTimeout(t);
    room.timers.clear();
    this.later(room, room.settings.revealMs, () => {
      if (index + 1 < room.questions.length) this.ask(room, index + 1);
      else this.finish(room, { reason: 'completed' });
    });
  }

  async finish(room, { forfeit = null, reason }) {
    if (room.status === 'finished' || room.status === 'cancelled') return;
    if (room.status === 'starting') { this.cancelRoom(room, 'opponent_left'); return; }
    const wasWaiting = room.status === 'waiting';
    room.status = 'finished';
    for (const t of room.timers) clearTimeout(t);
    if (wasWaiting) { this.release(room); return; }
    const { settings } = room;
    const forfeitSlot = room.players.findIndex(pl => pl.userId === forfeit);
    let winnerSlot = null;
    if (forfeitSlot >= 0) winnerSlot = 1 - forfeitSlot;
    else if (room.scores[0] !== room.scores[1]) winnerSlot = room.scores[0] > room.scores[1] ? 0 : 1;
    const correctCount = (slot) => room.answers.filter(a => a && a[slot] && a[slot].correct).length;
    const results = new Map();
    try {
      await withTransaction(async (client) => {
        for (const [slot, pl] of room.players.entries()) {
          if (pl.bot) continue;
          const won = winnerSlot === slot;
          const draw = winnerSlot === null;
          const r = { coins: 0, diamonds: 0, points: correctCount(slot) * settings.pointsPerCorrect + (won ? settings.winPoints : 0) };
          if (won) {
            r.coins = settings.winCoins;
            r.diamonds = settings.winDiamonds;
            await applyCoins(client, pl.userId, r.coins, 'duel_win', room.id);
            await applyDiamonds(client, pl.userId, r.diamonds, 'duel_win', room.id);
          } else if (draw) {
            r.coins = settings.entry;
            await applyCoins(client, pl.userId, r.coins, 'duel_refund', room.id);
          }
          await addPoints(client, pl.userId, r.points);
          await client.query('UPDATE users SET correct_answers = correct_answers + $2 WHERE id = $1', [pl.userId, correctCount(slot)]);
          results.set(slot, r);
        }
        const winner = winnerSlot === null ? null : room.players[winnerSlot].userId || null;
        await client.query(
          `UPDATE duels SET status = 'finished', scores = $2, winner = $3, reason = $4, finished_at = now() WHERE id = $1`,
          [room.id, room.scores, winner, reason]);
      });
    } catch (err) {
      this.log.error('duel finish failed', err);
    }
    const ids = room.players.filter(p => !p.bot).map(p => p.userId);
    const { rows: users } = await this.pool.query('SELECT * FROM users WHERE id = ANY($1)', [ids]);
    const byId = new Map(users.map(u => [u.id, u]));
    room.players.forEach((pl, slot) => {
      if (pl.bot) return;
      const r = results.get(slot) || { coins: 0, diamonds: 0, points: 0 };
      const opp = room.players[1 - slot];
      this.player(pl.userId).send('duel:end', {
        // A human opponent can be invited again (push); bots cannot.
        opponentId: opp && !opp.bot ? opp.userId : null,
        outcome: winnerSlot === null ? 'draw' : winnerSlot === slot ? 'win' : 'lose',
        reason: forfeitSlot === slot ? 'you_left' : reason,
        scores: { you: room.scores[slot], opponent: room.scores[1 - slot] },
        coinsEarned: r.coins, diamondsEarned: r.diamonds, pointsEarned: r.points,
        user: byId.get(pl.userId) ? publicUser(byId.get(pl.userId)) : null,
      });
    });
    this.release(room);
  }

  // Stops every timer and forgets all rooms and queues (tests, shutdown). Running duels stay 'active' in the DB.
  close() {
    for (const room of [...this.rooms.values()]) { room.status = 'cancelled'; this.release(room); }
    for (const queue of this.queues.values()) for (const e of queue) clearTimeout(e.botTimer);
    this.queues.clear();
    for (const p of this.players.values()) clearTimeout(p.disconnectTimer);
    this.players.clear();
  }

  // What a (re)connecting player needs to continue.
  snapshot(room, userId) {
    const slot = room.players.findIndex(p => p.userId === userId);
    const opp = room.players[1 - slot];
    const q = room.questions[room.index];
    const answered = room.answers[room.index] && room.answers[room.index][slot];
    return {
      duelId: room.id, status: room.status, code: room.code || null,
      topic: { id: room.topic.id, name: room.topic.name_he, icon: room.topic.icon }, reverse: room.reverse,
      opponent: opp ? (opp.bot ? { nickname: opp.bot.nickname, avatar: opp.bot.avatar } : opp.profile || null) : null,
      index: room.index, total: room.questions.length,
      question: room.status === 'playing' && q && !answered && room.revealed !== room.index ? q.public : null,
      secondsLeft: room.status === 'playing' ? Math.max(0, Math.round((room.settings.questionMs - (Date.now() - room.startedAt)) / 1000)) : null,
      scores: slot >= 0 ? { you: room.scores[slot], opponent: room.scores[1 - slot] } : null,
    };
  }
}

// Cancels an active duel and gives both players their entry back.
async function refundDuel(duelId, reason = 'cancelled') {
  await withTransaction(async (client) => {
    const { rows: [d] } = await client.query(
      `UPDATE duels SET status = 'cancelled', reason = $2, finished_at = now() WHERE id = $1 AND status = 'active'
       RETURNING player_a, player_b, entry`, [duelId, reason]);
    if (!d) return;
    for (const uid of [d.player_a, d.player_b].filter(Boolean)) await applyCoins(client, uid, d.entry, 'duel_refund', duelId);
  });
}

// Boot: duels left 'active' by a restart are cancelled and both entries refunded.
async function refundActiveDuels(pool) {
  const { rows } = await pool.query("SELECT id FROM duels WHERE status = 'active'");
  for (const d of rows) await refundDuel(d.id, 'server_restart');
  return rows.length;
}

module.exports = { DuelManager, DuelError, questionPoints, refundActiveDuels };
