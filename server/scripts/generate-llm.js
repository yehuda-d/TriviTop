// Usage:
//   node scripts/generate-llm.js --topic history --difficulty 1 --count 50
//   node scripts/generate-llm.js --all --count 30
//   node scripts/generate-llm.js --fill --target 200 --max 30   (top up thin topic/difficulty pairs)
const pool = require('../src/db');
const { runGeneration } = require('../src/questions/generate');
const { createGeminiProvider } = require('../src/questions/providers/gemini');
const { getCounts, planFill } = require('../src/questions/fill');
const { printStats } = require('./stats');

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

async function planJobs() {
  const count = Number(arg('count') || 20);
  if (argv.includes('--fill')) {
    return planFill(await getCounts(pool), { target: Number(arg('target') || 200), maxPerJob: Number(arg('max') || 30) });
  }
  if (argv.includes('--all')) {
    return (await getCounts(pool)).map(c => ({ topicSlug: c.slug, difficulty: c.difficulty, count }));
  }
  return [{ topicSlug: arg('topic'), difficulty: Number(arg('difficulty') || 1), count }];
}

async function main() {
  const provider = createGeminiProvider();
  const jobs = await planJobs();
  console.log(`${jobs.length} jobs, ${jobs.reduce((s, j) => s + j.count, 0)} questions requested (${provider.name})`);
  for (const job of jobs) {
    const r = await runGeneration({ provider, ...job });
    console.log(`${job.topicSlug}/${job.difficulty}: inserted=${r.inserted} skipped=${r.skipped} invalid=${r.invalid} rejected=${r.rejected}`);
  }
  await printStats(pool);
}

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
