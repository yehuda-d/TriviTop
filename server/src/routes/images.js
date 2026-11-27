const { Router } = require('express');
const pool = require('../db');
const images = require('../services/images');

const router = Router();

// Public (expo-image cannot send the bearer token); the id alone reveals nothing about the answer.
router.get('/questions/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(404).end();
  const { rows } = await pool.query('SELECT image_url FROM questions WHERE id = $1 AND image_url IS NOT NULL', [id]);
  if (!rows.length) return res.status(404).end();
  try {
    const img = await images.fetchImage(rows[0].image_url);
    res.set('Content-Type', img.contentType);
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.send(img.body);
  } catch {
    res.status(502).end();
  }
});

module.exports = router;
