// Readable one-line description of DB/network errors. Node's AggregateError (all addresses failed)
// has an empty message, so list each attempt. Never includes connection strings.
function describeError(err) {
  if (!err) return 'unknown error';
  const parts = [err.name, err.code, err.message].filter(Boolean);
  if (Array.isArray(err.errors)) {
    parts.push(err.errors.map(e => `${e.code || e.name} ${e.address || ''}:${e.port || ''}`).join('; '));
  }
  return parts.join(' | ') || String(err);
}

module.exports = { describeError };
