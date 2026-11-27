// Fetches a remote question image. Kept as a module function so tests can stub it.
async function fetchImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`image fetch failed: ${res.status}`);
  return { contentType: res.headers.get('content-type') || 'image/png', body: Buffer.from(await res.arrayBuffer()) };
}

module.exports = { fetchImage };
