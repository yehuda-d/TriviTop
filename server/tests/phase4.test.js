const request = require('supertest');
const app = require('../src/app');
const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { pickReverseWrong } = require('../src/services/questions');

let user, auth, topicId, levels;
beforeEach(async () => {
  await resetDb();
  const u = await createUser({ diamonds: 200 });
  user = u.user;
  auth = { Authorization: `Bearer ${u.token}` };
  await seedQuestions('history', 1, 40);
  await seedQuestions('history', 2, 30);
  topicId = (await pool.query("SELECT id FROM topics WHERE slug = 'history'")).rows[0].id;
  levels = (await pool.query('SELECT id, idx, is_reverse, is_boss, topic_id FROM path_levels ORDER BY world, idx')).rows;
});
afterAll(closeDb);

const start = (body) => request(app).post('/api/quiz/start').set(auth).send(body);
const answer = (sid, qid, a) => request(app).post(`/api/quiz/${sid}/answer`).set(auth).send({ questionId: qid, answer: a });
const finish = (sid) => request(app).post(`/api/quiz/${sid}/finish`).set(auth);
const board = (period, h = auth) => request(app).get(`/api/leaderboard?period=${period}`).set(h);
const wrongOf = (q) => q.answers.find(a => a !== 'נכון');

describe('reverse mode', () => {
  test('pickReverseWrong: far distractor for easy, close for hard', () => {
    const row = (difficulty) => ({ difficulty, wrong_answers: [{ text: 'רחוק', closeness: 1 }, { text: 'בינוני', closeness: 2 }, { text: 'קרוב', closeness: 3 }] });
    expect(pickReverseWrong(row(1))).toBe('רחוק');
    expect(pickReverseWrong(row(2))).toBe('בינוני');
    expect(pickReverseWrong(row(3))).toBe('קרוב');
  });

  test('free reverse: two answers, picking the wrong one is "correct"', async () => {
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1, reverse: true });
    expect(s.reverse).toBe(true);
    expect(s.questions.every(q => q.answers.length === 2 && q.answers.includes('נכון'))).toBe(true);
    const q = s.questions[0];
    const good = (await answer(s.sessionId, q.id, wrongOf(q))).body;
    expect(good).toMatchObject({ correct: true, correctAnswer: wrongOf(q), streak: 1 });
    const bad = (await answer(s.sessionId, s.questions[1].id, 'נכון')).body;
    expect(bad).toMatchObject({ correct: false, correctAnswer: wrongOf(s.questions[1]), streak: 0 });
  });

  test('reverse: no hint; reveal shows the answer to pick; skip keeps two answers', async () => {
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1, reverse: true });
    const help = (kind, q) => request(app).post(`/api/quiz/${s.sessionId}/${kind}`).set(auth)
      .send({ questionId: q.id, payWith: 'diamonds', requestId: `${kind}-${q.id}-request` });
    expect((await help('hint', s.questions[0])).body.error).toBe('hint_unavailable');
    expect((await help('reveal', s.questions[0])).body.correctAnswer).toBe(wrongOf(s.questions[0]));
    const skip = (await help('skip', s.questions[1])).body;
    expect(skip.replacement.answers).toHaveLength(2);
    expect((await answer(s.sessionId, skip.replacement.id, wrongOf(skip.replacement))).body.correct).toBe(true);
  });

  test('reverse batches from /more also have two answers', async () => {
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1, reverse: true });
    for (const q of s.questions.slice(0, 7)) await answer(s.sessionId, q.id, wrongOf(q));
    const m = (await request(app).post(`/api/quiz/${s.sessionId}/more`).set(auth)).body;
    expect(m.questions.every(q => q.answers.length === 2)).toBe(true);
    expect((await answer(s.sessionId, m.questions[0].id, wrongOf(m.questions[0]))).body.correct).toBe(true);
  });

  test('reverse and normal free play keep separate personal bests', async () => {
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1, reverse: true });
    for (const q of s.questions.slice(0, 3)) await answer(s.sessionId, q.id, wrongOf(q));
    await finish(s.sessionId);
    const st = (await request(app).get('/api/quiz/free-status').set(auth)).body;
    expect(st.bests).toEqual({});
    expect(st.reverseBests).toEqual({ [topicId]: 3 });
  });

  test('every 5th path level (not the boss) is a reverse level, and plays in reverse', async () => {
    expect(levels.filter(l => l.is_reverse).map(l => l.idx).slice(0, 3)).toEqual([5, 10, 15]);
    expect(levels.some(l => l.is_reverse && l.is_boss)).toBe(false);
    const lvl5 = levels.find(l => l.idx === 5);
    await pool.query('UPDATE path_levels SET topic_id = $1 WHERE id = $2', [topicId, lvl5.id]);
    await pool.query('INSERT INTO user_level_progress (user_id, level_id, stars, best_score) SELECT $1, id, 3, 15 FROM path_levels WHERE world = 1 AND idx < 5', [user.id]);
    const { body: s } = await start({ mode: 'path', levelId: lvl5.id });
    expect(s.reverse).toBe(true);
    expect(s.questions[0].answers).toHaveLength(2);
  });
});

describe('points and leaderboards', () => {
  const playPath = async () => {
    const { body: s } = await start({ mode: 'path', levelId: levels[0].id });
    for (const q of s.questions) await answer(s.sessionId, q.id, 'נכון');
    return (await finish(s.sessionId)).body;
  };

  test('finishing a quiz adds the points to the weekly and all-time boards', async () => {
    const f = await playPath();
    expect(f.xpEarned).toBe(150);
    const week = (await board('week')).body;
    expect(week.top[0]).toMatchObject({ rank: 1, nickname: 'בודק', points: 150, isMe: true });
    expect(week.me).toEqual({ rank: 1, points: 150 });
    expect((await board('all')).body.me).toEqual({ rank: 1, points: 150 });
  });

  test('streak rewards count as weekly points too', async () => {
    const { body: s } = await start({ mode: 'free', topicId, difficulty: 1 });
    for (const q of s.questions.slice(0, 5)) await answer(s.sessionId, q.id, 'נכון');
    expect((await board('week')).body.me.points).toBe(25);
  });

  test('ranking, ties, last week not counted, and my rank outside the top', async () => {
    const others = [];
    for (let i = 0; i < 3; i++) others.push(await createUser({ nickname: `שחקן${i}` }));
    await pool.query('UPDATE users SET xp = $2 WHERE id = $1', [others[0].user.id, 500]);
    await pool.query('UPDATE users SET xp = $2 WHERE id = $1', [others[1].user.id, 500]);
    await pool.query('UPDATE users SET xp = $2 WHERE id = $1', [user.id, 40]);
    const all = (await board('all')).body;
    expect(all.top.map(r => [r.rank, r.points])).toEqual([[1, 500], [1, 500], [3, 40]]);
    expect(all.me).toEqual({ rank: 3, points: 40 });

    const thisWeek = "((now() AT TIME ZONE 'Asia/Jerusalem')::date - extract(dow from (now() AT TIME ZONE 'Asia/Jerusalem')::date)::int)";
    await pool.query(`INSERT INTO weekly_points (user_id, week_start, points) VALUES ($1, ${thisWeek} - 7, 999), ($2, ${thisWeek}, 10)`,
      [user.id, others[2].user.id]);
    const week = (await board('week')).body;
    expect(week.top).toEqual([{ rank: 1, nickname: 'שחקן2', avatar: expect.any(String), points: 10, isMe: false }]);
    expect(week.me).toEqual({ rank: null, points: 0 });
  });

  test('top list is capped at 100', async () => {
    await pool.query(`INSERT INTO users (token_hash, nickname, xp) SELECT 'h' || g, 'n' || g, g FROM generate_series(1, 120) g`);
    const all = (await board('all')).body;
    expect(all.top).toHaveLength(100);
    expect(all.top[0].points).toBe(120);
  });
});
