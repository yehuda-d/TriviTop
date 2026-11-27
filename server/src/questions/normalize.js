const crypto = require('crypto');

function normalizeText(s) {
  return String(s)
    .replace(/[֑-ׇ]/g, '')            // Hebrew niqqud and cantillation
    .replace(/[\p{P}\p{S}״׳"'`]/gu, ' ')       // punctuation, symbols, quotes
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function textHash(text, imageUrl = null) {
  return crypto.createHash('sha256').update(`${normalizeText(text)}|${imageUrl || ''}`).digest('hex');
}

module.exports = { normalizeText, textHash };
