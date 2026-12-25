const fs = require('fs');
const path = require('path');
const { pool, resetDb, closeDb } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closeDb);

// The column itself is added by the migration run in global setup; re-running the rest of the file is idempotent.
const MIGRATION = fs.readFileSync(path.join(__dirname, '../db/migrations/022_songs_on_path.sql'), 'utf8')
  .replace(/^ALTER TABLE.*$/m, '');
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

test('review-all topic: questions that pass the checks are saved inactive for manual review', async () => {
  const { runGeneration } = require('../src/questions/generate');
  await pool.query("UPDATE topics SET review_all = true WHERE slug = 'history'");
  const q = { text: 'מי היה ראש הממשלה הראשון של ישראל?', correct_answer: 'דוד בן גוריון', difficulty: 1, explanation: null,
    wrong_answers: [{ text: 'גולדה מאיר', closeness: 2 }, { text: 'מנחם בגין', closeness: 2 }, { text: 'לוי אשכול', closeness: 2 }] };
  const provider = { generate: async () => [q], verify: async ({ questions }) => questions.map(() => true) };
  const r = await runGeneration({ provider, topicSlug: 'history', difficulty: 1, count: 1, batchSize: 1, delayMs: 0, log: () => {} });
  expect(r).toMatchObject({ inserted: 1, pending: 1 });
  const { rows } = await pool.query('SELECT is_active, needs_review, review_note FROM questions');
  expect(rows).toEqual([{ is_active: false, needs_review: true, review_note: 'עבר בדיקה אוטומטית, מחכה לבדיקה ידנית' }]);
});
