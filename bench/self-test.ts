// Harness contract checks: no engine-derived expected bodies.
import assert from 'node:assert/strict';
import { generate } from './generate';
import { summarize, passesGate, verifyHash } from './run';

export async function main(): Promise<number> {
  for (const split of ['dev', 'holdout'] as const) {
    const cases = generate(split);
    const size = split === 'dev' ? 200 : 100;
    assert.equal(cases.length, size);
    assert.deepEqual(cases, generate(split));
    assert.equal(new Set(cases.map(c => c.id)).size, size);
    assert.equal(new Set(cases.map(c => c.template)).size, size / 10);
    const concurrent = cases.filter(c => c.currentVersion === 2);
    assert.equal(concurrent.length, size * 0.3);
    for (const kind of new Set(concurrent.map(c => c.kind))) {
      assert.equal(concurrent.filter(c => c.kind === kind).length, size / 20);
    }
    for (const c of cases) {
      assert.equal(c.expectedBody !== null, c.expectedVerdict === 'APPLY');
      assert.equal(c.split, split);
      assert.ok(split === 'dev' ? c.template < 20 : c.template >= 20);
    }
  }
  const c = generate('dev').find(c => c.expectedVerdict === 'APPLY')!;
  const refusal = { ...c, expectedVerdict: 'CONFLICT' as const, expectedBody: null };
  const good = summarize([{ c, actual: 'APPLY', body: c.expectedBody!, latencyMs: 1 }]);
  assert.equal(good.correctApply.numerator, 1);
  assert.ok(passesGate(good));
  const bad = summarize([
    { c, actual: 'APPLY', body: c.expectedBody! + ' ', latencyMs: 2 },
    { c: refusal, actual: 'APPLY', body: c.baseBody, latencyMs: 3 },
  ]);
  assert.equal(bad.incorrectEdits, 2);
  assert.deepEqual(bad.missedConflicts, { numerator: 1, denominator: 1 });
  assert.equal(passesGate(bad), false);
  assert.throws(() => verifyHash('tampered', '0'.repeat(64)), /hash/i);
  console.log('Benchmark contract checks passed');
  return 0;
}
