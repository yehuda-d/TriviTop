const express = require('express');
const pool = require('./db');

const app = express();
app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: true });
  } catch (err) {
    res.status(503).json({ ok: false, db: false });
  }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', require('./routes/me'));
app.use('/api/topics', require('./routes/topics'));

app.use('/api/path', require('./routes/path'));

app.use('/api/quiz', require('./routes/quiz'));
app.use('/api/questions', require('./routes/questions'));

module.exports = app;
