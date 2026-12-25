// Counts questions per (topic, difficulty) for every active topic except flags (generated from open data):
// n = active questions, waiting = questions saved for manual review and not checked yet.
async function getCounts(pool) {
  const { rows } = await pool.query(`
    SELECT t.slug, d.difficulty, t.review_all,
      COUNT(q.id) FILTER (WHERE q.is_active)::int AS n,
      COUNT(q.id) FILTER (WHERE q.needs_review)::int AS waiting
    FROM topics t
    CROSS JOIN (VALUES (1), (2), (3)) AS d(difficulty)
    LEFT JOIN questions q ON q.topic_id = t.id AND q.difficulty = d.difficulty AND (q.is_active OR q.needs_review)
    WHERE t.is_active AND t.slug <> 'flags'
    GROUP BY t.slug, t.sort, t.review_all, d.difficulty
    ORDER BY t.sort, d.difficulty`);
  return rows;
}

// Topics whose questions all wait for manual review get at most this many waiting per difficulty, so the
// nightly fill does not pile up more than the user can check.
const MAX_WAITING = 20;

// Jobs that top each (topic, difficulty) up to `target`, at most `maxPerJob` each, thinnest first.
// Waiting questions count toward the target (they are on their way in).
function planFill(counts, { target, maxPerJob }) {
  return counts
    .map(c => {
      const have = c.n + (c.waiting || 0);
      const room = c.review_all ? MAX_WAITING - (c.waiting || 0) : Infinity;
      return { c, have, count: Math.min(maxPerJob, target - have, room) };
    })
    .filter(j => j.count > 0)
    .sort((a, b) => a.have - b.have)
    .map(({ c, count }) => ({ topicSlug: c.slug, difficulty: c.difficulty, count }));
}

module.exports = { getCounts, planFill, MAX_WAITING };
