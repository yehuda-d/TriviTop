// Weekly numbers email (GitHub Actions, Saturday evening): players, games, top topics, purchases,
// rewarded ads, question reports, feedback and job health, this week against last week.
// Read-only. The repository is public, so nothing from the report is printed to the job log;
// it only goes to the email. A Claude scheduled task reads this email at 20:00 and sends the final review.
//
// Env: DATABASE_URL, GMAIL_USER, GMAIL_APP_PASSWORD, REPORT_TO (optional, default GMAIL_USER),
//      BACKUP_RUNS / GENERATE_RUNS (optional: JSON arrays of the week's run conclusions).

const DAY = 86400000;
const SUBJECT_PREFIX = 'טריוויטופ: נתונים שבועיים';

async function one(pool, sql, params) {
  const { rows } = await pool.query(sql, params);
  return rows[0];
}

async function collectReport(pool, now = new Date()) {
  const end = now;
  const start = new Date(now.getTime() - 7 * DAY);
  const prevStart = new Date(now.getTime() - 14 * DAY);
  const W = [start, end];
  const P = [prevStart, start];

  const countUsers = (r) => one(pool, 'SELECT COUNT(*)::int AS n FROM users WHERE created_at >= $1 AND created_at < $2', r);
  const ACTIVE = `SELECT user_id FROM quiz_sessions WHERE started_at >= $1 AND started_at < $2
    UNION SELECT player_a FROM duels WHERE created_at >= $1 AND created_at < $2
    UNION SELECT player_b FROM duels WHERE player_b IS NOT NULL AND created_at >= $1 AND created_at < $2`;
  const countActive = (r) => one(pool, `SELECT COUNT(*)::int AS n FROM (${ACTIVE}) a`, r);
  const gamesByMode = async (r) => Object.fromEntries((await pool.query(
    `SELECT mode, COUNT(*)::int AS n FROM quiz_sessions WHERE started_at >= $1 AND started_at < $2 GROUP BY mode ORDER BY mode`, r)).rows
    .map(x => [x.mode, x.n]));

  const duels = await one(pool,
    `SELECT COUNT(*) FILTER (WHERE player_b IS NOT NULL)::int AS human, COUNT(*) FILTER (WHERE player_b IS NULL)::int AS bot
     FROM duels WHERE created_at >= $1 AND created_at < $2`, W);

  const { rows: topTopics } = await pool.query(
    `SELECT t.name_he AS name, COUNT(*)::int AS games FROM (
       SELECT COALESCE(s.topic_id, pl.topic_id) AS topic_id FROM quiz_sessions s LEFT JOIN path_levels pl ON pl.id = s.level_id
       WHERE COALESCE(s.topic_id, pl.topic_id) IS NOT NULL AND s.started_at >= $1 AND s.started_at < $2
       UNION ALL SELECT topic_id FROM duels WHERE topic_id IS NOT NULL AND created_at >= $1 AND created_at < $2
     ) g JOIN topics t ON t.id = g.topic_id
     GROUP BY t.name_he ORDER BY games DESC, t.name_he LIMIT 5`, W);

  const { rows: purchases } = await pool.query(
    `SELECT product_id, COUNT(*)::int AS count FROM purchases WHERE created_at >= $1 AND created_at < $2
     GROUP BY product_id ORDER BY count DESC, product_id`, W);

  const rewardedAds = Object.fromEntries((await pool.query(
    `SELECT purpose, COUNT(*)::int AS n FROM ad_rewards
     WHERE status IN ('granted', 'consumed') AND granted_at >= $1 AND granted_at < $2
     GROUP BY purpose ORDER BY purpose`, W)).rows.map(x => [x.purpose, x.n]));

  const { rows: reports } = await pool.query(
    `SELECT q.id, t.name_he AS topic, q.text, q.correct_answer,
            ARRAY(SELECT w->>'text' FROM jsonb_array_elements(q.wrong_answers) w) AS wrong_answers,
            q.explanation, q.is_active, COUNT(*)::int AS count, array_agg(r.reason) AS reasons
     FROM question_reports r JOIN questions q ON q.id = r.question_id JOIN topics t ON t.id = q.topic_id
     WHERE r.created_at >= $1 AND r.created_at < $2
     GROUP BY q.id, t.name_he ORDER BY count DESC, q.id`, W);

  const { rows: feedback } = await pool.query(
    `SELECT message, app_version, device, created_at FROM feedback WHERE created_at >= $1 AND created_at < $2 ORDER BY created_at`, W);

  const [nw, np, aw, ap, returning, gw, gp, size, questions] = await Promise.all([
    countUsers(W), countUsers(P), countActive(W), countActive(P),
    one(pool, `SELECT COUNT(*)::int AS n FROM (${ACTIVE}) a WHERE user_id IN (${ACTIVE.replace(/\$1/g, '$3').replace(/\$2/g, '$4')})`, [...W, ...P]),
    gamesByMode(W), gamesByMode(P),
    one(pool, 'SELECT pg_database_size(current_database())::bigint AS b'),
    one(pool, 'SELECT COUNT(*)::int AS n FROM questions WHERE is_active'),
  ]);

  return {
    start, end,
    newUsers: { week: nw.n, prev: np.n },
    activeUsers: { week: aw.n, prev: ap.n },
    returningUsers: returning.n,
    games: { week: gw, prev: gp },
    duels,
    topTopics,
    purchases,
    rewardedAds,
    reports,
    feedback,
    dbSizeMb: Math.round(Number(size.b) / 1048576),
    activeQuestions: questions.n,
  };
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const IL = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' });
const ilDate = (d) => IL.format(d).replace(/\//g, '.');

const MODES = { free: 'משחק חופשי', path: 'מסלול', daily: 'אתגר יומי', master: 'מאסטר' };
const PURPOSES = { hint: 'רמז', skip: 'דילוג', reveal: 'חשיפה', wheel: 'גלגל', diamonds: 'יהלומים', duel_entry: 'כניסה לדו-קרב', revive: 'המשך אחרי פסילה', free_game: 'משחק חינם', coins: 'מטבעות' };

const jobLine = (j) => (j ? `${j.success} הצליחו, ${j.failure} נכשלו` : 'לא ידוע');

function renderReport(d, jobs = {}) {
  const subject = `${SUBJECT_PREFIX} ${ilDate(new Date(d.end.getTime() - 6 * DAY)).slice(0, 5)}–${ilDate(d.end)}`;
  const totalGames = (g) => Object.values(g).reduce((a, b) => a + b, 0);
  const lines = [
    ['משתמשים חדשים', `${d.newUsers.week} (שבוע קודם: ${d.newUsers.prev})`],
    ['שחקנים פעילים', `${d.activeUsers.week} (שבוע קודם: ${d.activeUsers.prev})`],
    ['חזרו מהשבוע הקודם', `${d.returningUsers}`],
    ['משחקים', `${totalGames(d.games.week)} (שבוע קודם: ${totalGames(d.games.prev)})`],
    ['לפי מצב', Object.entries(d.games.week).map(([m, n]) => `${MODES[m] || m} ${n}`).join(', ') || 'אין'],
    ['דו-קרבות', `${d.duels.human} מול שחקנים, ${d.duels.bot} מול בוט`],
    ['רכישות', d.purchases.map(p => `${p.product_id} ×${p.count}`).join(', ') || 'אין'],
    ['פרסומות מתגמלות שנצפו', Object.entries(d.rewardedAds).map(([p, n]) => `${PURPOSES[p] || p} ${n}`).join(', ') || 'אין'],
    ['גיבוי לילי', jobLine(jobs.backups)],
    ['יצירת שאלות', jobLine(jobs.generation)],
    ['שאלות פעילות במאגר', `${d.activeQuestions}`],
    ['נפח המאגר', `${d.dbSizeMb} MB`],
  ];
  const topics = d.topTopics.map((t, i) => `${i + 1}. ${t.name}: ${t.games}`);
  const reports = d.reports.map(r =>
    `#${r.id} (${r.topic}, ${r.count} דיווחים: ${r.reasons.join(', ')}${r.is_active ? '' : ', מושבתת'})\n` +
    `  שאלה: ${r.text}\n  נכונה: ${r.correct_answer}\n  שגויות: ${r.wrong_answers.join(' / ')}\n  הסבר: ${r.explanation || '-'}`);
  const feedback = d.feedback.map(f => `- ${f.message} (${f.app_version || '?'}, ${f.device || '?'})`);

  const text = [
    subject, '',
    ...lines.map(([k, v]) => `${k}: ${v}`), '',
    'הנושאים הפופולריים:', ...(topics.length ? topics : ['אין']), '',
    `דיווחים על שאלות (${d.reports.length}):`, ...(reports.length ? reports : ['אין']), '',
    `משובים (${d.feedback.length}):`, ...(feedback.length ? feedback : ['אין']),
  ].join('\n');

  const section = (title, body) => `<h3 style="color:#1e3a8a;margin:20px 0 8px">${title}</h3>${body}`;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">
<h2 style="color:#b45309">${esc(subject)}</h2>
<table style="border-collapse:collapse">${lines.map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#555">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table>
${section('הנושאים הפופולריים', d.topTopics.length ? `<ol>${d.topTopics.map(t => `<li>${esc(t.name)}: ${t.games}</li>`).join('')}</ol>` : '<p>אין</p>')}
${section(`דיווחים על שאלות (${d.reports.length})`, d.reports.length ? d.reports.map(r => `<div style="border:1px solid #ddd;border-radius:8px;padding:8px 12px;margin:6px 0">
<div style="color:#555">#${r.id} · ${esc(r.topic)} · ${r.count} דיווחים: ${esc(r.reasons.join(', '))}${r.is_active ? '' : ' · מושבתת'}</div>
<div><b>${esc(r.text)}</b></div><div>✔ ${esc(r.correct_answer)}</div><div>✘ ${esc(r.wrong_answers.join(' / '))}</div>
<div style="color:#555">${esc(r.explanation || '')}</div></div>`).join('') : '<p>אין</p>')}
${section(`משובים (${d.feedback.length})`, d.feedback.length ? `<ul>${d.feedback.map(f => `<li>${esc(f.message)} <span style="color:#777">(${esc(f.app_version || '?')}, ${esc(f.device || '?')})</span></li>`).join('')}</ul>` : '<p>אין</p>')}
</div>`;
  return { subject, text, html };
}

function jobCounts(json) {
  if (!json) return undefined;
  try {
    const list = JSON.parse(json);
    return { success: list.filter(c => c === 'success').length, failure: list.filter(c => c && c !== 'success').length };
  } catch {
    return undefined;
  }
}

async function main() {
  const pool = require('../src/db');
  try {
    const data = await collectReport(pool);
    const mail = renderReport(data, { backups: jobCounts(process.env.BACKUP_RUNS), generation: jobCounts(process.env.GENERATE_RUNS) });
    const nodemailer = require('nodemailer');
    const transport = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    });
    await transport.sendMail({
      from: process.env.GMAIL_USER,
      to: process.env.REPORT_TO || process.env.GMAIL_USER,
      subject: mail.subject, text: mail.text, html: mail.html,
    });
    console.log('weekly report sent');
  } finally {
    await pool.end();
  }
}

module.exports = { collectReport, renderReport, jobCounts, SUBJECT_PREFIX };

if (require.main === module) {
  main().catch(e => { console.error('weekly report failed:', e.message); process.exitCode = 1; });
}
