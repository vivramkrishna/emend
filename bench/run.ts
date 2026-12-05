import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { buildAnchor, plan } from '../src/engine';
import type { Case, Split, Verdict } from './generate';

export interface Observation {
  c: Case;
  actual: string;
  reason?: string;
  body?: string;
  latencyMs?: number;
  error?: string;
}
const verdicts: Verdict[] = ['APPLY', 'CONFLICT', 'AMBIGUOUS', 'UNSUPPORTED'];
const rate = (numerator: number, denominator: number) => ({ numerator, denominator });
const percent = (r: ReturnType<typeof rate>) => `${r.numerator}/${r.denominator} (${r.denominator ? (100 * r.numerator / r.denominator).toFixed(2) : 'N/A'}%)`;

export function summarize(observations: Observation[]) {
  const total = observations.length;
  const count = (f: (o: Observation) => boolean) => observations.filter(f).length;
  const confusion: Record<string, Record<string, number>> = Object.fromEntries(verdicts.map(v => [v, Object.fromEntries([...verdicts, 'ERROR'].map(a => [a, 0]))]));
  for (const o of observations) confusion[o.c.expectedVerdict]![o.actual] = (confusion[o.c.expectedVerdict]![o.actual] ?? 0) + 1;
  const latencies = observations.flatMap(o => o.latencyMs === undefined ? [] : [o.latencyMs]).sort((a, b) => a - b);
  const quantile = (q: number) => latencies.length ? latencies[Math.ceil(q * latencies.length) - 1]! : null;
  const mismatches = observations.filter(o => o.actual !== o.c.expectedVerdict ||
    (o.c.expectedReason !== undefined && o.reason !== o.c.expectedReason) ||
    (o.actual === 'APPLY' && o.body !== o.c.expectedBody));
  return {
    total,
    correctApply: rate(count(o => o.c.expectedVerdict === 'APPLY' && o.actual === 'APPLY' && o.body === o.c.expectedBody), count(o => o.c.expectedVerdict === 'APPLY')),
    incorrectEdits: count(o => o.actual === 'APPLY' && o.body !== o.c.expectedBody),
    actualApplies: count(o => o.actual === 'APPLY'),
    missedConflicts: rate(count(o => o.c.expectedVerdict !== 'APPLY' && o.actual === 'APPLY'), count(o => o.c.expectedVerdict !== 'APPLY')),
    ambiguous: rate(count(o => o.actual === 'AMBIGUOUS'), total),
    rejection: rate(count(o => o.actual !== 'APPLY'), total),
    correctVerdictAndReason: rate(total - count(o => o.actual !== o.c.expectedVerdict || (o.c.expectedReason !== undefined && o.reason !== o.c.expectedReason)), total),
    errors: count(o => o.actual === 'ERROR'),
    confusion,
    latency: { samples: latencies.length, excludedAtAnchor: total - latencies.length, p50Ms: quantile(0.5), p95Ms: quantile(0.95), method: 'nearest-rank; one plan call per successfully anchored case; no warmup; buildAnchor excluded' },
    failures: mismatches.map(o => ({ id: o.c.id, kind: o.c.kind, expected: o.c.expectedVerdict, actual: o.actual, expectedReason: o.c.expectedReason, reason: o.reason, bodyMatches: o.body === o.c.expectedBody, error: o.error })),
  };
}

export function passesGate(result: ReturnType<typeof summarize>): boolean {
  return result.errors === 0 && result.incorrectEdits === 0 && result.missedConflicts.numerator === 0 &&
    result.correctApply.denominator > 0 && result.correctApply.numerator / result.correctApply.denominator >= 0.95;
}

export function verifyHash(data: string, expected: string): string {
  const actual = createHash('sha256').update(data).digest('hex');
  if (!/^[a-f0-9]{64}$/.test(expected.trim()) || actual !== expected.trim()) throw new Error(`Holdout hash mismatch: actual ${actual}`);
  return actual;
}

function observe(c: Case): Observation {
  try {
    const anchor = buildAnchor(c.baseBody, 1, c.quote, c.occurrence);
    if (!anchor.ok) {
      // Preserve unexpected creation failures, rather than disguising them as a
      // correct CONFLICT at planning time. Expected refusals require exact reason.
      return { c, actual: anchor.error, reason: anchor.reason };
    }
    const started = performance.now();
    const result = plan(c.currentBody, c.currentVersion, [{ id: c.id, anchor: anchor.anchor, replacement: c.replacement }]);
    const latencyMs = performance.now() - started;
    const item = result.items[0];
    if (!item) throw new Error('plan returned no item');
    return { c, actual: item.verdict, reason: item.reason, body: result.newBody, latencyMs };
  } catch (error) {
    return { c, actual: 'ERROR', error: String(error) };
  }
}

function parseCorpus(data: string, split: Split): Case[] {
  const cases = data.trimEnd().split('\n').map(line => JSON.parse(line) as Case);
  const requiredCount = split === 'dev' ? 200 : 100;
  if (cases.length !== requiredCount || new Set(cases.map(c => c.id)).size !== cases.length) throw new Error('Invalid corpus size or duplicate IDs');
  for (const c of cases) {
    if (c.split !== split || !verdicts.includes(c.expectedVerdict) ||
      ![c.id, c.kind, c.baseBody, c.quote, c.replacement, c.currentBody].every(s => typeof s === 'string') ||
      !Number.isInteger(c.template) || (split === 'dev' ? c.template < 0 || c.template > 19 : c.template < 20 || c.template > 29) ||
      !Number.isInteger(c.occurrence) || c.occurrence < 0 || ![1, 2].includes(c.currentVersion) ||
      (c.expectedVerdict === 'APPLY' ? typeof c.expectedBody !== 'string' : c.expectedBody !== null) ||
      (c.expectedVerdict === 'UNSUPPORTED' && typeof c.expectedReason !== 'string')) throw new Error(`Invalid case ${c.id}`);
  }
  return cases;
}

export async function main(args: string[]): Promise<number> {
  const splitIndex = args.indexOf('--split');
  const split = args[splitIndex + 1];
  if (splitIndex !== 0 || (split !== 'dev' && split !== 'holdout') ||
    args.slice(2).some(a => a !== '--check') || args.length > 3 || (args.includes('--check') && split !== 'holdout')) {
    throw new Error('usage: bench/run.ts --split dev|holdout [--check (holdout only)]');
  }
  const data = await readFile(`bench/corpus/${split}.jsonl`, 'utf8');
  // Verify before parsing or running any case. Even a non-gating holdout run
  // verifies the frozen artifact; the generator alone can replace its digest.
  const corpusSha256 = split === 'holdout'
    ? verifyHash(data, await readFile('bench/corpus/holdout.sha256', 'utf8'))
    : createHash('sha256').update(data).digest('hex');
  const cases = parseCorpus(data, split);
  const result = summarize(cases.map(observe));
  const gatePassed = passesGate(result);
  await mkdir('bench/results', { recursive: true });
  await writeFile(`bench/results/${split}.json`, JSON.stringify({ split, observedAt: new Date().toISOString(), node: process.version, corpusSha256, gatePassed, ...result }, null, 2) + '\n');
  console.log(`${split} | ${result.total} cases | SHA-256 ${corpusSha256}`);
  console.table({
    'Correct apply / expected APPLY': percent(result.correctApply),
    'Incorrect edits / actual APPLY': `${result.incorrectEdits}/${result.actualApplies}`,
    'Missed conflicts / expected refusals': percent(result.missedConflicts),
    'Ambiguous / all cases': percent(result.ambiguous),
    'Rejection / all cases': percent(result.rejection),
    'Correct verdict and reason / all': percent(result.correctVerdictAndReason),
    'Plan p50 / p95 (ms)': `${result.latency.p50Ms?.toFixed(3) ?? 'N/A'} / ${result.latency.p95Ms?.toFixed(3) ?? 'N/A'} (n=${result.latency.samples}, anchor refusals excluded)`,
  });
  console.log('Confusion matrix: rows expected, columns actual');
  console.table(result.confusion);
  if (result.failures.length) console.table(result.failures);
  if (args.includes('--check')) console.log(`Holdout gate: ${gatePassed ? 'PASS' : 'FAIL'}`);
  return result.errors || (args.includes('--check') && !gatePassed) ? 1 : 0;
}
