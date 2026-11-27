// Usage:
//   node scripts/generate-llm.js --topic history --difficulty 1 --count 50
//   node scripts/generate-llm.js --all --count 30
const pool = require('../src/db');
const { runGeneration } = require('../src/questions/generate');
const { createGeminiProvider } = require('../src/questions/providers/gemini');

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

async function main() {
  const provider = createGeminiProvider();
  const count = Number(arg('count') || 20);
  let jobs;
  if (argv.includes('--all')) {
    const { rows } = await pool.query("SELECT slug FROM topics WHERE is_active AND slug <> 'flags' ORDER BY sort");
    jobs = rows.flatMap(r => [1, 2, 3].map(d => ({ topicSlug: r.slug, difficulty: d })));
  } else {
    jobs = [{ topicSlug: arg('topic'), difficulty: Number(arg('difficulty') || 1) }];
  }
  for (const job of jobs) {
    const r = await runGeneration({ provider, count, ...job });
    console.log(`${job.topicSlug}/${job.difficulty}: inserted=${r.inserted} skipped=${r.skipped} invalid=${r.invalid}`);
  }
}

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
