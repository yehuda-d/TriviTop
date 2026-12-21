// Checks for "השלם את השורה" (complete the line) questions. Song lyrics are copyrighted and not on any open
// source, and Gemini often invents them, so a lyric question must pass one of two checks before it even
// reaches manual review:
//   1. Hebrew Wikisource has the text (public-domain poems: Bialik, Rachel, ...) and the answer follows the
//      line there. If Wikisource has the line with a different continuation, the question is rejected.
//   2. Otherwise, a blind check: two other models get only the start of the line and must complete it
//      themselves. Both must give the marked answer. A made-up line is almost never completed the same way twice.
const { createWikimediaFetcher } = require('./wikimedia');
const { QuotaExhaustedError } = require('./retry');

const API = 'https://he.wikisource.org/w/api.php';
const SEARCH_RESULTS = 2;

const NIQQUD = /[\u0591-\u05C7]/g;
const stripNiqqud = (s) => String(s || '').replace(NIQQUD, '');

// Words only: no niqqud, punctuation, quotes or line breaks.
function words(s) {
  return stripNiqqud(s)
    .replace(/[^\u05D0-\u05EAa-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// A leading ו ("and") is often added or dropped when a line is quoted: ignore it on the first word.
const dropVav = (ws) => (ws.length && ws[0].length > 1 && ws[0][0] === 'ו' ? [ws[0].slice(1), ...ws.slice(1)] : ws);
const startsWith = (ws, prefix) => prefix.every((w, i) => ws[i] === w);

// The quoted start of the line, e.g. השלם את השורה מתוך "שיר העמק": 'מה, מה לילה מליל...' → 'מה מה לילה מליל'.
// The song title (in double quotes before the colon) is optional.
function lyricParts(q) {
  const text = String(q.text || '');
  const colon = text.indexOf(':');
  if (colon < 0) return null;
  const head = text.slice(0, colon);
  const title = (head.match(/["“”״]([^"“”״]{2,60})["“”״]/) || [])[1] || null;
  let stem = text.slice(colon + 1).trim().replace(/[,\s]+$/, '');
  const quoted = stem.match(/^["'“”״׳](.*)["'“”״׳]$/s);
  if (quoted) stem = quoted[1];
  stem = stem.replace(/(\.{2,}|…)\s*$/, '').trim();
  if (words(stem).length < 2) return null;
  return { stem, title };
}

// Does a completion (from a model) give the marked answer? The model may repeat the start of the line or go on
// past the answer; a shorter completion counts only if it covers most of a long answer.
function completionMatches(stem, expected, got) {
  const e = dropVav(words(expected));
  let g = words(got);
  const s = words(stem);
  if (s.length && startsWith(g, s)) g = g.slice(s.length);
  g = dropVav(g);
  if (!e.length || !g.length) return false;
  if (startsWith(g, e)) return true;
  return e.length >= 3 && g.length >= Math.ceil(e.length * 0.6) && startsWith(e, g);
}

// What a source text says about the line: 'confirmed' (the answer follows the line), 'contradicted' (the line is
// there, followed by something else) or 'unknown' (the line is not there).
function sourceVerdict(sourceText, stem, expected) {
  const src = words(sourceText);
  const s = words(stem);
  const e = dropVav(words(expected));
  if (!s.length || !e.length) return 'unknown';
  let found = false;
  for (let i = 0; i + s.length <= src.length; i++) {
    if (!startsWith(src.slice(i, i + s.length), s)) continue;
    found = true;
    if (startsWith(dropVav(src.slice(i + s.length, i + s.length + e.length + 1)), e)) return 'confirmed';
  }
  return found ? 'contradicted' : 'unknown';
}

// q → 'confirmed' | 'contradicted' | 'unknown' (also 'unknown' when Wikisource fails).
function createWikisourceClient({ fetchFn, minIntervalMs, wait } = {}) {
  const getJson = createWikimediaFetcher({ api: API, fetchFn, minIntervalMs, wait });
  return async function wikisource(q) {
    const parts = lyricParts(q);
    if (!parts) return 'unknown';
    try {
      // Search ignores niqqud; the first 6 words as an exact phrase.
      const phrase = words(parts.stem).slice(0, 6).join(' ');
      const found = await getJson({ action: 'query', list: 'search', srsearch: `"${phrase}"`, srlimit: String(SEARCH_RESULTS) });
      let verdict = 'unknown';
      for (const { title } of found.query?.search || []) {
        const data = await getJson({ action: 'query', prop: 'extracts', explaintext: '1', titles: title });
        const page = Object.values(data.query?.pages || {})[0];
        const v = sourceVerdict(page?.extract || '', parts.stem, q.correct_answer);
        if (v === 'confirmed') return v;
        if (v === 'contradicted') verdict = v;
      }
      return verdict;
    } catch {
      return 'unknown';
    }
  };
}

const NOTE_SOURCE = 'אושר מול ויקיטקסט';
const NOTE_BLIND = 'שני מודלים השלימו את השורה בדיוק כך';

// Runs the checks on a batch of lyric questions. Returns { passed, rejected }: passed questions carry a
// review_note and still go to manual review (needs_review). generatorModel is skipped in the blind check.
async function checkLyrics({ provider, questions, wikisource, generatorModel, log = () => {}, label = '' }) {
  const passed = [];
  let rejected = 0;
  const blind = [];
  for (const q of questions) {
    const parts = lyricParts(q);
    if (!parts) { rejected++; continue; }
    const v = await wikisource(q);
    if (v === 'confirmed') passed.push({ ...q, needs_review: true, review_note: NOTE_SOURCE });
    else if (v === 'contradicted') rejected++;
    else blind.push({ q, parts });
  }
  if (!blind.length) return { passed, rejected };
  if (!provider.complete) return { passed, rejected: rejected + blind.length };

  const items = blind.map(b => b.parts);
  const answers = [];
  const skip = generatorModel ? [generatorModel] : [];
  try {
    for (let round = 0; round < 2; round++) {
      const { completions, model } = await provider.complete({ items, skipModels: skip });
      answers.push(completions);
      skip.push(model);
    }
  } catch (err) {
    if (err instanceof QuotaExhaustedError) throw err;
    log(`[${label}] blind lyric check failed: ${err.message}`);
    return { passed, rejected: rejected + blind.length };
  }
  blind.forEach(({ q, parts }, i) => {
    if (answers.every(a => completionMatches(parts.stem, q.correct_answer, a[i] || ''))) {
      passed.push({ ...q, needs_review: true, review_note: NOTE_BLIND });
    } else rejected++;
  });
  return { passed, rejected };
}

module.exports = {
  stripNiqqud, lyricParts, completionMatches, sourceVerdict, createWikisourceClient, checkLyrics,
};
