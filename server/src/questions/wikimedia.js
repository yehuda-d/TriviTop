// Polite JSON client for a Wikimedia API (Hebrew Wikipedia, Hebrew Wikisource).
// Wikimedia rate-limits anonymous clients: one request at a time, at most one a second, and back off on 429.
// The User-Agent is generic on purpose: no personal or project details go to outside services.
const HEADERS = { 'User-Agent': 'TriviTopFactCheck/1.0' };
const MIN_INTERVAL_MS = 1000;
const RETRIES = 2;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function createWikimediaFetcher({ api, fetchFn = fetch, minIntervalMs = MIN_INTERVAL_MS, wait = sleep }) {
  let last = 0;
  return async function getJson(params) {
    for (let attempt = 0; ; attempt++) {
      const gap = last + minIntervalMs - Date.now();
      if (gap > 0) await wait(gap);
      last = Date.now();
      const res = await fetchFn(`${api}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: HEADERS });
      if (res.ok) return res.json();
      if (res.status !== 429 || attempt >= RETRIES) throw new Error(`wikimedia ${res.status}`);
      await wait((Number(res.headers?.get?.('retry-after')) || 5 * (attempt + 1)) * 1000);
    }
  };
}

module.exports = { createWikimediaFetcher };
