// Usage:
//   node scripts/generate-llm.js --topic history --difficulty 1 --count 50
//   node scripts/generate-llm.js --all --count 30
//   node scripts/generate-llm.js --fill --target 500 --max 20 --minutes 320   (rounds over thin topic/difficulty pairs)
const pool = require('../src/db');
const { runGeneration } = require('../src/questions/generate');
const { createGeminiProvider } = require('../src/questions/providers/gemini');
const { getCounts, planFill } = require('../src/questions/fill');
const { QuotaExhaustedError } = require('../src/questions/retry');
const { printStats } = require('./stats');

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

async function planJobs() {
  const count = Number(arg('count') || 20);
  if (argv.includes('--all')) {
    return (await getCounts(pool)).map(c => ({ topicSlug: c.slug, difficulty: c.difficulty, count }));
  }
  return [{ topicSlug: arg('topic'), difficulty: Number(arg('difficulty') || 1), count }];
}

async function runJobs(provider, jobs, deadline) {
  let inserted = 0;
  for (const job of jobs) {
    if (Date.now() > deadline) break;
    const r = await runGeneration({ provider, ...job });
    inserted += r.inserted;
    console.log(`${job.topicSlug}/${job.difficulty}: inserted=${r.inserted} skipped=${r.skipped} invalid=${r.invalid} rejected=${r.rejected}${r.pending ? ` pending_review=${r.pending}` : ""}`);
  }
  return inserted;
}

// --fill: rounds of one batch per thin topic/difficulty (thinnest first), so every topic grows evenly,
// until the target is reached, the time budget ends, or every model's daily quota is used up.
async function fill(provider, deadline) {
  const target = Number(arg('target') || 200);
  const perRound = Number(arg('max') || 20);
  for (let round = 1; Date.now() < deadline; round++) {
    const jobs = planFill(await getCounts(pool), { target, maxPerJob: perRound });
    if (!jobs.length) { console.log('all topics reached the target'); return; }
    console.log(`round ${round}: ${jobs.length} jobs`);
    if (!(await runJobs(provider, jobs, deadline))) { console.log('nothing new this round, stopping'); return; }
  }
  console.log('time budget reached');
}

async function main() {
  const provider = createGeminiProvider();
  const deadline = Date.now() + Number(arg('minutes') || 600) * 60 * 1000;
  console.log(`provider ${provider.name}`);
  try {
    if (argv.includes('--fill')) await fill(provider, deadline);
    else await runJobs(provider, await planJobs(), deadline);
  } catch (err) {
    if (!(err instanceof QuotaExhaustedError)) throw err;
    console.log('daily quota used up on every model - stopping until the next run');
  }
  await printStats(pool);
}

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
