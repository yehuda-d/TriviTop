// Prints active question counts per topic and difficulty, plus questions disabled by player reports.
async function getStats(pool) {
  const { rows } = await pool.query(`
    SELECT t.slug,
      COUNT(*) FILTER (WHERE q.is_active AND q.difficulty = 1)::int AS d1,
      COUNT(*) FILTER (WHERE q.is_active AND q.difficulty = 2)::int AS d2,
      COUNT(*) FILTER (WHERE q.is_active AND q.difficulty = 3)::int AS d3,
      COUNT(*) FILTER (WHERE NOT q.is_active)::int AS disabled
    FROM topics t LEFT JOIN questions q ON q.topic_id = t.id
    WHERE t.is_active
    GROUP BY t.slug, t.sort ORDER BY t.sort`);
  return rows;
}

async function printStats(pool) {
  const rows = await getStats(pool);
  console.log('\ntopic         easy  medium  hard  disabled');
  for (const r of rows) {
    console.log(`${r.slug.padEnd(12)} ${String(r.d1).padStart(5)} ${String(r.d2).padStart(7)} ${String(r.d3).padStart(5)} ${String(r.disabled).padStart(9)}`);
  }
  const total = rows.reduce((s, r) => s + r.d1 + r.d2 + r.d3, 0);
  console.log(`total active: ${total}`);
}

module.exports = { getStats, printStats };

if (require.main === module) {
  const pool = require('../src/db');
  printStats(pool).catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
}
