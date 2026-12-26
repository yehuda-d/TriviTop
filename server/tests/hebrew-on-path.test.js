const fs = require('fs');
const path = require('path');
const { pool, resetDb, closeDb } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

const MIGRATION = fs.readFileSync(path.join(__dirname, '../db/migrations/023_hebrew_on_path.sql'), 'utf8');
const levelTopics = async (idx) => (await pool.query(
  'SELECT t.slug FROM path_levels l JOIN topics t ON t.id = l.topic_id WHERE l.idx = $1 ORDER BY l.world', [idx]
)).rows.map(r => r.slug);

test('migration 023: hebrew becomes active and takes level 19 in every world', async () => {
  await pool.query("INSERT INTO topics (slug, name_he, icon, sort, is_active, review_all) VALUES ('hebrew', 'עברית וביטויים', '💬', 22, false, true)");
  const before18 = await levelTopics(18);
  await pool.query(MIGRATION);
  expect(await levelTopics(19)).toEqual(['hebrew', 'hebrew', 'hebrew', 'hebrew', 'hebrew']);
  expect(await levelTopics(18)).toEqual(before18);
  const { rows: [t] } = await pool.query("SELECT is_active, review_all FROM topics WHERE slug = 'hebrew'");
  expect(t).toEqual({ is_active: true, review_all: true });
});

test('migration 023 leaves level 19 alone when the topic does not exist', async () => {
  const before = await levelTopics(19);
  await pool.query(MIGRATION);
  expect(await levelTopics(19)).toEqual(before);
});
