const { loadCountries, closeness, difficultyFor, buildFlagQuestion, buildContinentQuestion, buildAreaQuestion, makeRng } = require('../src/questions/geo');
const { validateRawQuestion } = require('../src/questions/validate');

const all = loadCountries();
const by = (cc) => all.find(c => c.cca2 === cc);
const rng = makeRng(42);

test('loads UN members with Hebrew names', () => {
  expect(all.length).toBeGreaterThan(150);
  expect(by('IL').nameHe).toBe('ישראל');
  all.forEach(c => expect(c.nameHe).toBeTruthy());
});

test('closeness by subregion/region', () => {
  expect(closeness(by('FR'), by('DE'))).toBe(3);
  expect(closeness(by('FR'), by('PL'))).toBe(2);
  expect(closeness(by('FR'), by('JP'))).toBe(1);
});

test('difficultyFor: well-known 1, big 2, else 3', () => {
  expect(difficultyFor(by('IL'))).toBe(1);
  expect(difficultyFor(by('KZ'))).toBe(2);
  expect(difficultyFor(by('LS'))).toBe(3);
});

test('flag question validates and correct answer is not among wrong ones', () => {
  const q = buildFlagQuestion(by('FR'), all, rng);
  const v = validateRawQuestion(q);
  expect(v.ok).toBe(true);
  expect(q.text).toBe('לאיזו מדינה שייך הדגל הזה?');
  expect(q.image_url).toBe('https://flagcdn.com/w320/fr.png');
  expect(q.correct_answer).toBe('צרפת');
  expect(q.wrong_answers.map(w => w.text)).not.toContain('צרפת');
});

test('continent question uses Hebrew continent names', () => {
  const q = buildContinentQuestion(by('JP'), rng);
  expect(validateRawQuestion(q).ok).toBe(true);
  expect(q.text).toBe('באיזו יבשת נמצאת יפן?');
  expect(q.correct_answer).toBe('אסיה');
});

test('area question: the correct answer has the largest area', () => {
  const group = [by('RU'), by('FR'), by('IL'), by('EG')];
  const q = buildAreaQuestion(group, rng);
  expect(validateRawQuestion(q).ok).toBe(true);
  expect(q.correct_answer).toBe(by('RU').nameHe);
});
