// A question "gives away" its answer when the answer is written in the question itself,
// e.g. "מי היה אבא של בני קורח?" → "קורח". Matches the whole answer as separate word(s),
// optionally with one Hebrew prefix letter (ב/ה/ו/ל/מ/ש/כ), ignoring niqqud and punctuation.
const PUNCT = /["'״׳`?!.,:;()[\]{}\-–—/]/g;
const norm = (s) => String(s || '').toLowerCase().replace(/[֑-ׇ]/g, '').replace(PUNCT, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function answerInQuestion(text, answer) {
  const a = norm(answer);
  if (a.length < 2) return false;
  return new RegExp(`(^| )[בהולמשכ]?${escapeRe(a)}( |$)`).test(norm(text));
}

// Turns off active questions that give their answer away; returns how many.
async function deactivateLeakyQuestions(db) {
  const { rows } = await db.query('SELECT id, text, correct_answer FROM questions WHERE is_active');
  const ids = rows.filter(q => answerInQuestion(q.text, q.correct_answer)).map(q => q.id);
  if (ids.length) await db.query('UPDATE questions SET is_active = false WHERE id = ANY($1)', [ids]);
  return ids.length;
}

module.exports = { answerInQuestion, deactivateLeakyQuestions };
