const { Router } = require('express');
const pool = require('../db');

const router = Router();

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, slug, name_he AS name, icon FROM topics WHERE is_active ORDER BY sort'
  );
  res.json(rows);
});

module.exports = router;
