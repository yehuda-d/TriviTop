// Test provider: each generate() call returns (or throws) the next scripted batch.
function createFakeProvider(batches) {
  const calls = [];
  let i = 0;
  return {
    name: 'fake',
    calls,
    async generate(args) {
      calls.push(args);
      const next = batches[i++] ?? [];
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

module.exports = { createFakeProvider };
