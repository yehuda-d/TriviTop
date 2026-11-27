const crypto = require('crypto');

function normalizeText(s) {
  return String(s)
    .replace(/[֑-ׇ]/g, '')            // Hebrew niqqud and cantillation
    .replace(/[\p{P}\p{S}״׳"'`]/gu, ' ')       // punctuation, symbols, quotes
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// answers (optional): [correct, ...wrong] — used for generated questions that share a template text.
function textHash(text, imageUrl = null, answers = null) {
  const answerKey = answers ? [answers[0], ...answers.slice(1).map(normalizeText).sort()].map(normalizeText).join(',') : '';
  return crypto.createHash('sha256').update(`${normalizeText(text)}|${imageUrl || ''}|${answerKey}`).digest('hex');
}

module.exports = { normalizeText, textHash };
