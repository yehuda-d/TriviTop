const worldCountries = require('world-countries');
const isoCountries = require('i18n-iso-countries');

isoCountries.registerLocale(require('i18n-iso-countries/langs/he.json'));

const CONTINENTS_HE = { Africa: 'אפריקה', Americas: 'אמריקה', Asia: 'אסיה', Europe: 'אירופה', Oceania: 'אוקיאניה' };

const WELL_KNOWN = new Set([
  'IL', 'US', 'FR', 'GB', 'DE', 'IT', 'ES', 'JP', 'CN', 'BR', 'AR', 'CA', 'MX', 'RU', 'IN', 'EG', 'GR', 'TR', 'AU',
  'PT', 'NL', 'BE', 'CH', 'SE', 'NO', 'DK', 'FI', 'PL', 'UA', 'IE', 'AT', 'KR', 'TH', 'ZA', 'NG', 'MA', 'JO', 'SA',
  'IR', 'NZ', 'CY', 'CU', 'CO', 'CL',
]);

function loadCountries() {
  return worldCountries
    .filter(c => c.unMember && CONTINENTS_HE[c.region])
    .map(c => ({
      cca2: c.cca2,
      nameHe: isoCountries.getName(c.cca2, 'he'),
      region: c.region,
      subregion: c.subregion,
      area: c.area,
    }))
    .filter(c => c.nameHe);
}

function difficultyFor(country) {
  if (WELL_KNOWN.has(country.cca2)) return 1;
  if (country.area > 300000) return 2;
  return 3;
}

function closeness(a, b) {
  if (a.subregion && a.subregion === b.subregion) return 3;
  if (a.region === b.region) return 2;
  return 1;
}

// Deterministic PRNG (mulberry32) so generator runs are reproducible with --seed.
function makeRng(seed = Date.now()) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWith(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Easy questions prefer far-away distractors, hard ones prefer close ones.
function pickDistractors(country, all, difficulty, rng) {
  const order = { 1: [1, 2, 3], 2: [2, 3, 1], 3: [3, 2, 1] }[difficulty];
  const others = shuffleWith(all.filter(c => c.cca2 !== country.cca2), rng);
  const picked = [];
  for (const level of order) {
    for (const c of others) {
      if (picked.length === 3) break;
      if (closeness(country, c) === level && !picked.includes(c)) picked.push(c);
    }
  }
  return picked.map(c => ({ text: c.nameHe, closeness: closeness(country, c) }));
}

function buildFlagQuestion(country, all, rng) {
  const difficulty = difficultyFor(country);
  return {
    text: 'לאיזו מדינה שייך הדגל הזה?',
    image_url: `https://flagcdn.com/w320/${country.cca2.toLowerCase()}.png`,
    correct_answer: country.nameHe,
    wrong_answers: pickDistractors(country, all, difficulty, rng),
    difficulty,
  };
}

function buildContinentQuestion(country, rng) {
  const correct = CONTINENTS_HE[country.region];
  const wrong = shuffleWith(Object.values(CONTINENTS_HE).filter(n => n !== correct), rng).slice(0, 3);
  return {
    text: `באיזו יבשת נמצאת ${country.nameHe}?`,
    correct_answer: correct,
    wrong_answers: wrong.map(text => ({ text, closeness: 2 })),
    difficulty: difficultyFor(country),
  };
}

function buildAreaQuestion(group4, rng) {
  const sorted = [...group4].sort((a, b) => b.area - a.area);
  const [largest, ...rest] = sorted;
  return {
    text: 'איזו מהמדינות הבאות הגדולה ביותר בשטח?',
    correct_answer: largest.nameHe,
    wrong_answers: shuffleWith(rest, rng).map(c => {
      const ratio = c.area / largest.area;
      return { text: c.nameHe, closeness: ratio > 0.7 ? 3 : ratio > 0.4 ? 2 : 1 };
    }),
    difficulty: Math.max(...group4.map(difficultyFor)),
  };
}

// Four countries whose areas differ pairwise by at least 20%.
function pickAreaGroup(all, rng, tries = 50) {
  for (let t = 0; t < tries; t++) {
    const g = shuffleWith(all, rng).slice(0, 4).sort((a, b) => b.area - a.area);
    if (g.every((c, i) => i === 0 || c.area <= g[i - 1].area * 0.8)) return g;
  }
  return null;
}

module.exports = {
  CONTINENTS_HE, loadCountries, difficultyFor, closeness, makeRng,
  buildFlagQuestion, buildContinentQuestion, buildAreaQuestion, pickAreaGroup,
};
