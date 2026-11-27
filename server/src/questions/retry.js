const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function isTransient(err) {
  const status = err && (err.status || err.code);
  if ([429, 500, 502, 503, 504].includes(Number(status))) return true;
  return /timeout|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|ECONNRESET|ETIMEDOUT/i.test(String(err && err.message));
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

// Retries transient failures (overload, rate limit, timeouts) with exponential backoff.
async function withRetry(fn, { retries = 3, baseDelayMs = 5000, timeoutMs = 90000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs);
    } catch (err) {
      if (attempt >= retries || !isTransient(err)) throw err;
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
}

module.exports = { withRetry, isTransient };
