// Achievements: goals computed from what the game already records; the player claims each one's
// diamonds once (user_achievements). Order here is the order on the screen.
const ACHIEVEMENTS = [
  { key: 'levels_1', icon: '👣', title: 'צעד ראשון', desc: 'סיימו שלב ראשון במסלול', stat: 'levels', goal: 1, diamonds: 10 },
  { key: 'levels_10', icon: '🧗', title: 'מטפסים', desc: 'סיימו 10 שלבים במסלול', stat: 'levels', goal: 10, diamonds: 25 },
  { key: 'levels_50', icon: '🏔️', title: 'כובשי פסגות', desc: 'סיימו 50 שלבים במסלול', stat: 'levels', goal: 50, diamonds: 75 },
  { key: 'stars3_10', icon: '🌟', title: 'מושלמים', desc: '3 כוכבים ב-10 שלבים', stat: 'stars3', goal: 10, diamonds: 40 },
  { key: 'master_5', icon: '🎓', title: 'מאסטר', desc: 'עברו 5 שלבי מאסטר', stat: 'master', goal: 5, diamonds: 50 },
  { key: 'correct_100', icon: '🧠', title: 'יודעי דבר', desc: '100 תשובות נכונות', stat: 'correct', goal: 100, diamonds: 20 },
  { key: 'correct_500', icon: '📚', title: 'אנציקלופדיה מהלכת', desc: '500 תשובות נכונות', stat: 'correct', goal: 500, diamonds: 50 },
  { key: 'correct_2000', icon: '🦉', title: 'חכמי הדור', desc: '2,000 תשובות נכונות', stat: 'correct', goal: 2000, diamonds: 150 },
  { key: 'duel_1', icon: '⚔️', title: 'ניצחון ראשון', desc: 'נצחו בדו-קרב', stat: 'duelWins', goal: 1, diamonds: 10 },
  { key: 'duel_10', icon: '🛡️', title: 'לוחמים', desc: 'נצחו ב-10 דו-קרבות', stat: 'duelWins', goal: 10, diamonds: 40 },
  { key: 'duel_50', icon: '🏆', title: 'אלופי הזירה', desc: 'נצחו ב-50 דו-קרבות', stat: 'duelWins', goal: 50, diamonds: 120 },
  { key: 'daily_3', icon: '🔥', title: 'מתחממים', desc: 'רצף של 3 ימים באתגר היומי', stat: 'dailyStreak', goal: 3, diamonds: 15 },
  { key: 'daily_7', icon: '📅', title: 'שבוע מושלם', desc: 'רצף של 7 ימים באתגר היומי', stat: 'dailyStreak', goal: 7, diamonds: 40 },
  { key: 'daily_30', icon: '💯', title: 'בלתי ניתנים לעצירה', desc: 'רצף של 30 ימים באתגר היומי', stat: 'dailyStreak', goal: 30, diamonds: 150 },
  { key: 'free_20', icon: '♾️', title: 'על גל', desc: '20 תשובות נכונות ברצף במשחק חופשי', stat: 'freeBest', goal: 20, diamonds: 30 },
  { key: 'points_5000', icon: '⭐', title: 'אספני נקודות', desc: 'צברו 5,000 נקודות', stat: 'points', goal: 5000, diamonds: 50 },
  { key: 'wheel_10', icon: '🎡', title: 'מסובבים', desc: 'סובבו את גלגל המזל 10 פעמים', stat: 'spins', goal: 10, diamonds: 15 },
];
const BY_KEY = new Map(ACHIEVEMENTS.map(a => [a.key, a]));

// One query for every stat (db is a pool or a client inside a transaction).
async function loadStats(db, userId) {
  const { rows: [s] } = await db.query(
    `SELECT
       (SELECT count(*) FROM user_level_progress WHERE user_id = $1 AND stars >= 1)::int AS levels,
       (SELECT count(*) FROM user_level_progress WHERE user_id = $1 AND stars = 3)::int AS stars3,
       (SELECT count(*) FROM user_level_progress WHERE user_id = $1 AND master_done)::int AS master,
       (SELECT count(*) FROM duels WHERE winner = $1 AND status = 'finished')::int AS "duelWins",
       (SELECT COALESCE(max(best_streak), 0) FROM free_bests WHERE user_id = $1)::int AS "freeBest",
       (SELECT count(*) FROM wheel_spins WHERE user_id = $1)::int AS spins,
       u.correct_answers AS correct, u.best_challenge_streak AS "dailyStreak", u.xp AS points
     FROM users u WHERE u.id = $1`, [userId]);
  return s;
}

async function listAchievements(db, userId) {
  const stats = await loadStats(db, userId);
  const { rows } = await db.query('SELECT key FROM user_achievements WHERE user_id = $1', [userId]);
  const claimed = new Set(rows.map(r => r.key));
  return ACHIEVEMENTS.map(({ stat, ...a }) => ({
    ...a, progress: Math.min(stats[stat], a.goal), done: stats[stat] >= a.goal, claimed: claimed.has(a.key),
  }));
}

module.exports = { ACHIEVEMENTS, BY_KEY, loadStats, listAchievements };
