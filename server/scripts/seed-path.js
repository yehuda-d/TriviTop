const WORLD_MIX = [
  { 1: 80, 2: 20, 3: 0 },
  { 1: 60, 2: 35, 3: 5 },
  { 1: 40, 2: 45, 3: 15 },
  { 1: 25, 2: 50, 3: 25 },
  { 1: 15, 2: 45, 3: 40 },
];
// Boss levels use the next world's mix ("one step harder"); the last world's boss gets this.
const FINAL_BOSS_MIX = { 1: 5, 2: 40, 3: 55 };

function buildPathLevels(topics) {
  const levels = [];
  for (let n = 1; n <= 100; n++) {
    const world = Math.ceil(n / 20);
    const idx = ((n - 1) % 20) + 1;
    const isBoss = idx === 20;
    levels.push({
      world,
      idx,
      // Every level has its own topic (a mixed quiz is saved for the future daily challenge).
      topic_id: topics[(n - 1) % topics.length].id,
      difficulty_mix: isBoss ? (WORLD_MIX[world] || FINAL_BOSS_MIX) : WORLD_MIX[world - 1],
      is_reverse: idx % 5 === 0 && !isBoss,
      is_boss: isBoss,
    });
  }
  return levels;
}

async function seedPath(pool) {
  const { rows: topics } = await pool.query('SELECT id, slug FROM topics WHERE is_active AND NOT is_special ORDER BY sort');
  for (const l of buildPathLevels(topics)) {
    await pool.query(
      `INSERT INTO path_levels (world, idx, topic_id, difficulty_mix, is_reverse, is_boss)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (world, idx) DO NOTHING`,
      [l.world, l.idx, l.topic_id, JSON.stringify(l.difficulty_mix), l.is_reverse, l.is_boss]
    );
  }
}

module.exports = { buildPathLevels, seedPath };

if (require.main === module) {
  const pool = require('../src/db');
  seedPath(pool).then(() => console.log('Path seeded')).catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
}
