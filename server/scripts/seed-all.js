const fs = require('fs');
const path = require('path');
const { seedPath } = require('./seed-path');
const { seedGeoIfEmpty } = require('./generate-geo');
const { deactivateNearDuplicates } = require('../src/questions/insert');
const { refundActiveDuels } = require('../src/duel/engine');
const { deactivateLeakyQuestions } = require('../src/questions/leak');

const SEEDS_DIR = path.join(__dirname, '..', 'db', 'seeds');

async function seedAll(pool) {
  for (const f of fs.readdirSync(SEEDS_DIR).filter(f => f.endsWith('.sql')).sort()) {
    await pool.query(fs.readFileSync(path.join(SEEDS_DIR, f), 'utf8'));
  }
  await seedPath(pool);
  await seedGeoIfEmpty(pool);
  const removed = await deactivateNearDuplicates(pool);
  if (removed) console.log(`deactivated ${removed} near-duplicate questions`);
  const leaky = await deactivateLeakyQuestions(pool);
  if (leaky) console.log(`deactivated ${leaky} questions that give their answer away`);
  // Runs on boot: a restart ends every live duel, so give their coins back.
  const refunded = await refundActiveDuels(pool);
  if (refunded) console.log(`refunded ${refunded} interrupted duels`);
}

module.exports = { seedAll };

if (require.main === module) {
  const pool = require('../src/db');
  seedAll(pool).then(() => console.log('Seeded')).catch(e => { console.error('seed failed:', require('../src/describeError').describeError(e)); process.exitCode = 1; }).finally(() => pool.end());
}
