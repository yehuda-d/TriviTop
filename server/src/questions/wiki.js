// Fact-check context from Hebrew Wikipedia, for topics the model's own memory is not good enough for
// (Israeli songs: who sang, wrote, composed, which year). The verifier only approves a question that
// these extracts support.
const API = 'https://he.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'TriviTopFactCheck/1.0' };
const PAGES_PER_TERM = 2;
const MAX_CHARS = 3000;
// Wikimedia rate-limits anonymous clients: one request at a time, at most one a second, and back off on 429.
const MIN_INTERVAL_MS = 1000;
const RETRIES = 2;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// "השלם את השורה..." questions quote lyrics, which Wikipedia does not have: they go to manual review.
const isLyricQuestion = (q) => /^\s*השלם/.test(q.text);

// Quoted names in the question (song/album titles), then the correct answer, then the question itself.
// Hebrew abbreviations (בע"מ, שב"ק) use the same marks, so only quotes that wrap 2+ letters with spaces around count.
function searchTerms(q) {
  const quoted = [...q.text.matchAll(/(?:^|[\s(])["“”״']([^"“”״']{2,40})["“”״'](?=$|[\s),.?:;])/g)].map(m => m[1].trim());
  const terms = [...quoted.slice(0, 2), q.correct_answer.trim()];
  if (!quoted.length) terms.push(q.text.replace(/[?"“”״']/g, ' ').trim());
  return [...new Set(terms.filter(Boolean))];
}

function createWikiClient({ fetchFn = fetch, minIntervalMs = MIN_INTERVAL_MS, wait = sleep } = {}) {
  let last = 0;
  const cache = new Map();

  async function getJson(params) {
    for (let attempt = 0; ; attempt++) {
      const gap = last + minIntervalMs - Date.now();
      if (gap > 0) await wait(gap);
      last = Date.now();
      const res = await fetchFn(`${API}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: HEADERS });
      if (res.ok) return res.json();
      if (res.status !== 429 || attempt >= RETRIES) throw new Error(`wikipedia ${res.status}`);
      await wait((Number(res.headers?.get?.('retry-after')) || 5 * (attempt + 1)) * 1000);
    }
  }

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
