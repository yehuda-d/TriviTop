const { pool, resetDb, closeDb, createUser, seedQuestions } = require('./helpers/db');
const { collectReport, renderReport } = require('../scripts/weekly-report');

const NOW = new Date('2027-01-09T18:00:00Z');
const daysAgo = (d) => new Date(NOW.getTime() - d * 86400000);

async function session(userId, mode, topicSlug, when) {
  await pool.query(
    `INSERT INTO quiz_sessions (user_id, mode, topic_id, question_ids, started_at, finished_at)
     VALUES ($1, $2, (SELECT id FROM topics WHERE slug = $3), '{}', $4, $4)`,
    [userId, mode, topicSlug, when]);
}

let data;
let qid;

beforeAll(async () => {
  await resetDb();
  const { user: u1 } = await createUser({ nickname: 'חדש' });
  const { user: u2 } = await createUser({ nickname: 'חוזר' });
  const { user: u3 } = await createUser({ nickname: 'נעלם' });
  await pool.query('UPDATE users SET created_at = $2 WHERE id = $1', [u1.id, daysAgo(1)]);
  await pool.query('UPDATE users SET created_at = $2 WHERE id = $1', [u2.id, daysAgo(10)]);
  await pool.query('UPDATE users SET created_at = $2 WHERE id = $1', [u3.id, daysAgo(30)]);

  await session(u1.id, 'free', 'history', daysAgo(1));
  await session(u1.id, 'free', 'history', daysAgo(2));
  await session(u2.id, 'path', 'sports', daysAgo(3));
  await session(u2.id, 'path', 'sports', daysAgo(9));
  await session(u3.id, 'free', 'movies', daysAgo(8));

  await pool.query(
    `INSERT INTO duels (player_a, player_b, entry, question_ids, status, created_at) VALUES ($1, $2, 10, '{}', 'finished', $3)`,
    [u1.id, u2.id, daysAgo(2)]);
  await pool.query(
    `INSERT INTO duels (player_a, bot_name, entry, question_ids, status, created_at) VALUES ($1, 'בוט', 10, '{}', 'finished', $2)`,
    [u1.id, daysAgo(2)]);

  await pool.query(
    `INSERT INTO purchases (user_id, product_id, purchase_token, kind, created_at) VALUES ($1, 'diamonds_100', 'tok-1', 'consumable', $2)`,
    [u2.id, daysAgo(1)]);
  for (let i = 0; i < 2; i++) {
    await pool.query(
      `INSERT INTO ad_rewards (user_id, purpose, status, created_at, granted_at) VALUES ($1, 'hint', 'granted', $2, $2)`,
      [u1.id, daysAgo(1)]);
  }
  await pool.query(
    `INSERT INTO ad_rewards (user_id, purpose, status, created_at) VALUES ($1, 'wheel', 'pending', $2)`,
    [u1.id, daysAgo(1)]);

  [qid] = await seedQuestions('history', 1, 1);
  await pool.query(`INSERT INTO question_reports (user_id, question_id, reason, created_at) VALUES ($1, $2, 'wrong_answer', $3)`, [u1.id, qid, daysAgo(1)]);
  await pool.query(`INSERT INTO question_reports (user_id, question_id, reason, created_at) VALUES ($1, $2, 'typo', $3)`, [u2.id, qid, daysAgo(2)]);
  await pool.query(`INSERT INTO question_reports (user_id, question_id, reason, created_at) VALUES ($1, $2, 'old', $3)`, [u3.id, qid, daysAgo(12)]);

  await pool.query(`INSERT INTO feedback (user_id, message, app_version, device, created_at) VALUES ($1, '<b>אהבתי</b>', '1.2.0', 'Pixel 8', $2)`, [u1.id, daysAgo(1)]);

  data = await collectReport(pool, NOW);
});

afterAll(closeDb);

test('counts new and active players this week against last week', () => {
  expect(data.newUsers).toEqual({ week: 1, prev: 1 });
  expect(data.activeUsers).toEqual({ week: 2, prev: 2 });
  expect(data.returningUsers).toBe(1);
});

test('counts games by mode and duels against friends and bots', () => {
  expect(data.games.week).toEqual({ free: 2, path: 1 });
  expect(data.games.prev).toEqual({ free: 1, path: 1 });
  expect(data.duels).toEqual({ human: 1, bot: 1 });
});

test('lists the most played topics this week, most first', () => {
  expect(data.topTopics[0]).toEqual({ name: 'היסטוריה', games: 2 });
  expect(data.topTopics[1]).toEqual({ name: 'ספורט', games: 1 });
  expect(data.topTopics).toHaveLength(2);
});

test('lists purchases and granted rewarded ads only', () => {
  expect(data.purchases).toEqual([{ product_id: 'diamonds_100', count: 1 }]);
  expect(data.rewardedAds).toEqual({ hint: 2 });
});

test('groups this week\'s question reports per question with the full question', () => {
  expect(data.reports).toHaveLength(1);
  const r = data.reports[0];
  expect(r.id).toBe(qid);
  expect(r.count).toBe(2);
  expect(r.reasons.sort()).toEqual(['typo', 'wrong_answer']);
  expect(r.correct_answer).toBe('נכון');
  expect(r.wrong_answers).toEqual(['לא1', 'לא2', 'לא3']);
  expect(r.topic).toBe('היסטוריה');
});

test('includes this week\'s feedback messages and the database size', () => {
  expect(data.feedback).toEqual([expect.objectContaining({ message: '<b>אהבתי</b>', app_version: '1.2.0', device: 'Pixel 8' })]);
  expect(data.dbSizeMb).toBeGreaterThan(0);
  expect(data.activeQuestions).toBe(1);
});

test('renders a Hebrew email with escaped player text and the job statuses', () => {
  const mail = renderReport(data, { backups: { success: 6, failure: 1 }, generation: { success: 7, failure: 0 } });
  expect(mail.subject).toBe('טריוויטופ: נתונים שבועיים 03.01–09.01.2027');
  expect(mail.html).toContain('dir="rtl"');
  expect(mail.html).toContain('&lt;b&gt;אהבתי&lt;/b&gt;');
  expect(mail.html).not.toContain('<b>אהבתי</b>');
  expect(mail.html).toContain('היסטוריה');
  expect(mail.html).toContain('diamonds_100');
  expect(mail.html).toContain('6 הצליחו, 1 נכשלו');
  expect(mail.text).toContain('משתמשים חדשים: 1 (שבוע קודם: 1)');
});

test('a path game counts toward the topic of its level', async () => {
  const { rows: [lvl] } = await pool.query(
    `SELECT pl.id, t.name_he FROM path_levels pl JOIN topics t ON t.id = pl.topic_id WHERE t.slug = 'sports' LIMIT 1`);
  const { user } = await createUser({ nickname: 'מסלול' });
  await pool.query(
    `INSERT INTO quiz_sessions (user_id, mode, level_id, question_ids, started_at) VALUES ($1, 'path', $2, '{}', $3)`,
    [user.id, lvl.id, daysAgo(1)]);
  const d = await collectReport(pool, NOW);
  expect(d.topTopics.find(t => t.name === lvl.name_he).games).toBe(2);
});
