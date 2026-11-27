// Usage: node scripts/generate-geo.js [--seed 123] [--area 150]
const { loadCountries, makeRng, buildFlagQuestion, buildContinentQuestion, buildAreaQuestion, pickAreaGroup } = require('../src/questions/geo');
const { validateRawQuestion } = require('../src/questions/validate');
const { insertQuestions } = require('../src/questions/insert');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

async function generateGeo({ seed = Date.now(), areaCount = 150 } = {}) {
  const rng = makeRng(seed);
  const all = loadCountries();
  const rows = [];
  const push = (q, topic_slug) => {
    const v = validateRawQuestion(q);
    if (v.ok) rows.push({ ...v.value, topic_slug, source: 'generated' });
  };
  for (const c of all) {
    push(buildFlagQuestion(c, all, rng), 'flags');
    push(buildContinentQuestion(c, rng), 'geography');
  }
  for (let i = 0; i < areaCount; i++) {
    const g = pickAreaGroup(all, rng);
    if (g) push(buildAreaQuestion(g, rng), 'geography');
  }
  const result = await insertQuestions(rows);
  console.log(`geo: countries=${all.length} candidates=${rows.length} inserted=${result.inserted} skipped=${result.skipped}`);
  return result;
}

// Used on server start: fills flags/geography only when the flags topic is still empty.
async function seedGeoIfEmpty(pool) {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM questions q JOIN topics t ON t.id = q.topic_id WHERE t.slug = 'flags'");
  if (rows[0].n > 0) return { inserted: 0, skipped: 0, ran: false };
  return { ...(await generateGeo({ seed: 1 })), ran: true };
}

module.exports = { generateGeo, seedGeoIfEmpty };

if (require.main === module) {
  const pool = require('../src/db');
  generateGeo({ seed: arg('seed', Date.now()), areaCount: arg('area', 150) })
    .catch(e => { console.error(e); process.exitCode = 1; })
    .finally(() => pool.end());
}
