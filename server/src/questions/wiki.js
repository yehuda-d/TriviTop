// Fact-check context from Hebrew Wikipedia, for topics the model's own memory is not good enough for
// (Israeli songs: who sang, wrote, composed, which year). The verifier only approves a question that
// these extracts support.
const { createWikimediaFetcher } = require('./wikimedia');

const API = 'https://he.wikipedia.org/w/api.php';
const PAGES_PER_TERM = 2;
const MAX_CHARS = 3000;

// "השלם את השורה..." questions quote lyrics, which Wikipedia does not have: lyrics.js checks them instead.
const isLyricQuestion = (q) => /^\s*השלם/.test(q.text);

// Quoted names in the question (song/album titles), then the correct answer, then the question itself.
// Hebrew abbreviations (בע"מ, שב"ק) use the same marks, so only quotes that wrap 2+ letters with spaces around count.
function searchTerms(q) {
  const quoted = [...q.text.matchAll(/(?:^|[\s(])["“”״']([^"“”״']{2,40})["“”״'](?=$|[\s),.?:;])/g)].map(m => m[1].trim());
  const terms = [...quoted.slice(0, 2), q.correct_answer.trim()];
  if (!quoted.length) terms.push(q.text.replace(/[?"“”״']/g, ' ').trim());
  return [...new Set(terms.filter(Boolean))];
}

function createWikiClient({ fetchFn, minIntervalMs, wait } = {}) {
  const getJson = createWikimediaFetcher({ api: API, fetchFn, minIntervalMs, wait });
  const cache = new Map();

  // Top pages for one search term, with their intros (one request: search + extracts together).
  async function pagesFor(term) {
    if (!cache.has(term)) {
      const data = await getJson({
        action: 'query', generator: 'search', gsrsearch: term, gsrlimit: String(PAGES_PER_TERM),
        prop: 'extracts', exintro: '1', explaintext: '1', exlimit: String(PAGES_PER_TERM),
      });
      const pages = Object.values(data.query?.pages || {})
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .filter(p => p.extract)
        .map(p => ({ title: p.title, extract: p.extract.trim() }));
      cache.set(term, pages);
    }
    return cache.get(term);
  }

  // Intro extracts for the question's search terms ('' when nothing was found or Wikipedia failed).
  return async function wikiContext(q) {
    try {
      const seen = new Set();
      const parts = [];
      for (const term of searchTerms(q)) {
        for (const p of await pagesFor(term)) {
          if (seen.has(p.title)) continue;
          seen.add(p.title);
          parts.push(`[${p.title}] ${p.extract}`);
        }
      }
      return parts.join('\n').slice(0, MAX_CHARS);
    } catch {
      return '';
    }
  };
}

module.exports = { createWikiClient, searchTerms, isLyricQuestion };
