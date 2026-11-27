// Usage: node scripts/generate-geo.js [--seed 123] [--area 150]
const { loadCountries, makeRng, buildFlagQuestion, buildContinentQuestion, buildAreaQuestion, pickAreaGroup } = require('../src/questions/geo');
const { validateRawQuestion } = require('../src/questions/validate');
const { insertQuestions } = require('../src/questions/insert');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

async function main() {
  const rng = makeRng(arg('seed', Date.now()));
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
  for (let i = 0; i < arg('area', 150); i++) {
    const g = pickAreaGroup(all, rng);
    if (g) push(buildAreaQuestion(g, rng), 'geography');
  }
  const result = await insertQuestions(rows);
  console.log(`countries=${all.length} candidates=${rows.length} inserted=${result.inserted} skipped=${result.skipped}`);
}

if (require.main === module) {
  const pool = require('../src/db');
  main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
}
