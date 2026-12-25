const fs = require('fs');
const path = require('path');
const { pool, resetDb, closeDb } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

const MIGRATION = fs.readFileSync(path.join(__dirname, '../db/migrations/022_songs_on_path.sql'), 'utf8');
const levelTopics = async (idx) => (await pool.query(
  'SELECT t.slug FROM path_levels l JOIN topics t ON t.id = l.topic_id WHERE l.idx = $1 ORDER BY l.world', [idx]
)).rows.map(r => r.slug);

test('migration 022: Israeli songs become active and take level 6 in every world', async () => {
  await pool.query("INSERT INTO topics (slug, name_he, icon, sort, is_active) VALUES ('israeli-songs', 'שירים ישראליים', '🎤', 21, false)");
  const before7 = await levelTopics(7);
  await pool.query(MIGRATION);
  expect(await levelTopics(6)).toEqual(['israeli-songs', 'israeli-songs', 'israeli-songs', 'israeli-songs', 'israeli-songs']);
  expect(await levelTopics(7)).toEqual(before7);
  const { rows: [t] } = await pool.query("SELECT is_active FROM topics WHERE slug = 'israeli-songs'");
  expect(t.is_active).toBe(true);
});

test('migration 022 leaves level 6 alone when the topic does not exist', async () => {
  const before = await levelTopics(6);
  await pool.query(MIGRATION);
  expect(await levelTopics(6)).toEqual(before);
});
