const { TODAY_IL } = require('./israelDate');

// Sunday of the current Israel week.
const WEEK_START_IL = `(${TODAY_IL} - extract(dow from ${TODAY_IL})::int)`;

// Points are the player's XP: all-time on users.xp, plus this week's total for the weekly board.
async function addPoints(client, userId, points) {
  if (!(points > 0)) return;
  await client.query('UPDATE users SET xp = xp + $2 WHERE id = $1', [userId, points]);
  await client.query(
    `INSERT INTO weekly_points (user_id, week_start, points) VALUES ($1, ${WEEK_START_IL}, $2)
     ON CONFLICT (user_id, week_start) DO UPDATE SET points = weekly_points.points + EXCLUDED.points`,
    [userId, points]);
}

module.exports = { addPoints, WEEK_START_IL };
