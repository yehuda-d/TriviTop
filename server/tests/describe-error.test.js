const { describeError } = require('../src/describeError');

test('describes AggregateError attempts even with an empty message', () => {
  const inner = Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT', address: '1.2.3.4', port: 5432 });
  const agg = new AggregateError([inner], '');
  agg.code = 'ETIMEDOUT';
  const text = describeError(agg);
  expect(text).toContain('ETIMEDOUT');
  expect(text).toContain('1.2.3.4:5432');
});
