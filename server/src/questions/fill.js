// Counts active questions per (topic, difficulty) for every active topic except flags (generated from open data).
async function getCounts(pool) {
  const { rows } = await pool.query(`
    SELECT t.slug, d.difficulty, COUNT(q.id)::int AS n
    FROM topics t
    CROSS JOIN (VALUES (1), (2), (3)) AS d(difficulty)
    LEFT JOIN questions q ON q.topic_id = t.id AND q.difficulty = d.difficulty AND q.is_active
    WHERE t.is_active AND t.slug <> 'flags'
    GROUP BY t.slug, t.sort, d.difficulty
    ORDER BY t.sort, d.difficulty`);
  return rows;
}

// Jobs that top each (topic, difficulty) up to `target`, at most `maxPerJob` each, thinnest first.
function planFill(counts, { target, maxPerJob }) {
  return counts
    .filter(c => c.n < target)
    .sort((a, b) => a.n - b.n)
    .map(c => ({ topicSlug: c.slug, difficulty: c.difficulty, count: Math.min(maxPerJob, target - c.n) }));
}

module.exports = { getCounts, planFill };
