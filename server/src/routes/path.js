const { Router } = require('express');
const pool = require('../db');
const { requireUser } = require('../auth');

function isUnlocked(levelIndexGlobal, prevStars) {
  return levelIndexGlobal === 1 || prevStars >= 1;
}

async function loadPath(client, userId) {
  const { rows } = await client.query(
    `SELECT l.id, l.world, l.idx, l.is_boss, l.is_reverse, t.slug, t.name_he, t.icon, COALESCE(p.stars, 0) AS stars, COALESCE(p.master_done, false) AS master_done
     FROM path_levels l
     LEFT JOIN topics t ON t.id = l.topic_id
     LEFT JOIN user_level_progress p ON p.level_id = l.id AND p.user_id = $1
     ORDER BY l.world, l.idx`, [userId]);
  let prevStars = 0;
  return rows.map((r, i) => {
    const level = {
      id: r.id, world: r.world, idx: r.idx,
      topic: r.slug ? { slug: r.slug, name: r.name_he, icon: r.icon } : null,
      isBoss: r.is_boss, isReverse: r.is_reverse, stars: r.stars, masterDone: r.master_done,
      unlocked: isUnlocked(i + 1, prevStars),
    };
    prevStars = r.stars;
    return level;
  });
}

const router = Router();
router.use(requireUser);

router.get('/', async (req, res) => {
  const levels = await loadPath(pool, req.user.id);
  const current = levels.find(l => l.unlocked && l.stars === 0) || levels[levels.length - 1];
  res.json({ levels, currentLevelId: current ? current.id : null });
});

module.exports = router;
module.exports.isUnlocked = isUnlocked;
module.exports.loadPath = loadPath;
