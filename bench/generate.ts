// Independent synthetic oracle: this module deliberately imports no engine code.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

export type Split = 'dev' | 'holdout';
export type Verdict = 'APPLY' | 'CONFLICT' | 'AMBIGUOUS' | 'UNSUPPORTED';
export interface Case {
  id: string;
  split: Split;
  template: number;
  kind: string;
  baseBody: string;
  quote: string;
  occurrence: number;
  replacement: string;
  currentBody: string;
  currentVersion: number;
  expectedVerdict: Verdict;
  expectedReason?: string;
  expectedBody: string | null;
}

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

// Each topic defines a separate page template; style, block order, and target
// container vary as well as wording. Holdout topics never occur in dev.
const topics = [
  'Returns', 'Access recovery', 'Shipping questions', 'Retention', 'Backup restore',
  'Billing questions', 'Travel', 'Queue recovery', 'Support questions', 'Equipment',
  'Cache refresh', 'Account questions', 'Training', 'Index rebuild', 'Delivery questions',
  'Leave', 'Service restart', 'Renewal questions', 'Review', 'Archive restore',
  'Transfer questions', 'Procurement', 'Mirror recovery', 'Export questions', 'Maintenance',
  'Token rotation', 'Import questions', 'Scheduling', 'Failover', 'Warranty questions',
];
const styles = ['policy', 'runbook', 'FAQ'];
const containers = [
  ['<p>', '</p>'], ['<h3>', '</h3>'], ['<ul><li>', '</li></ul>'],
  ['<table><tbody><tr><td>', '</td></tr></tbody></table>'],
  ['<ac:structured-macro ac:name="info"><ac:rich-text-body><p>', '</p></ac:rich-text-body></ac:structured-macro>'],
  ['<ol><li>', '</li></ol>'],
];
const concurrentKinds = ['edit-target', 'edit-same-block', 'duplicate-block', 'move-block', 'delete-target', 'insert-phrase'];

export function generate(split: Split): Case[] {
  const random = mulberry32(split === 'dev' ? 20261201 : 20261216);
  const start = split === 'dev' ? 0 : 20;
  const end = split === 'dev' ? 20 : 30;
  const cases: Case[] = [];
  for (let template = start; template < end; template++) {
    const topic = topics[template]!;
    const style = styles[template % 3]!;
    const days = String(10 + Math.floor(random() * 10));
    const nextDays = String(30 + Math.floor(random() * 10));
    const department = ['Orchid', 'Cobalt', 'Juniper', 'Amber'][Math.floor(random() * 4)]!;
    const [open, close] = containers[template % containers.length]!;
    const quote = `within ${days} days`;
    const replacement = `within ${nextDays} days`;
    const target = (value = days, tail = 'after approval.') => `${open}${department} ${topic}: respond within ${value} days ${tail}${close}`;
    const rich = (value = days) => `<p>R&amp;D team&rsquo;s within&nbsp;<strong>${value} days</strong> 👍🏽 <em>ready</em>.</p>`;
    const repeated = (chosen = days) => `<p>First desk: allow ${days} hours.</p><p>Second desk: allow ${chosen} hours.</p><p>Third desk: allow ${days} hours.</p>`;
    const head = `<h1>${topic} ${style}</h1><p>Synthetic ${department} handbook 👩‍👩‍👧.</p>`;
    const extras = [
      '<ul><li>Check the draft.</li><li>Record the outcome.</li></ul>',
      '<table><tbody><tr><th>Owner</th><td>Fictional review desk</td></tr></tbody></table>',
      '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Keep the synthetic evidence.</p></ac:rich-text-body></ac:structured-macro>',
      '<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[retries=3]]></ac:plain-text-body></ac:structured-macro>',
      '<ac:structured-macro ac:name="jira"><ac:rich-text-body><p>Fictional ticket details</p></ac:rich-text-body></ac:structured-macro>',
      '<p>See <a href="https://example.invalid/policy">the policy</a> page.</p>',
      '<p>Boundary ends here.</p><p>Next paragraph starts.</p>',
      '<p>Ask <ac:link><ri:user ri:account-id="x"/></ac:link> today.</p>',
    ];
    // Stable seeded rotation changes surroundings without changing source pieces.
    const rotation = Math.floor(random() * extras.length);
    const rest = extras.slice(rotation).concat(extras.slice(0, rotation)).join('');
    const render = (block = target(), richBlock = rich(), repeatBlock = repeated(), moved = false, extra = '') =>
      head + (moved ? '' : block) + richBlock + rest + repeatBlock + (moved ? block : '') + extra;
    const baseBody = render();
    const add = (kind: string, fields: Partial<Case> = {}) => {
      cases.push({ id: `${split}-${String(template).padStart(2, '0')}-${kind}`, split, template, kind,
        baseBody, quote, occurrence: 0, replacement, currentBody: baseBody, currentVersion: 1,
        expectedVerdict: 'APPLY', expectedBody: render(target(nextDays)), ...fields });
    };
    // Full target quote has a second occurrence in the rich block, so select the
    // contextual target uniquely for concurrent cases (the rich quote is separate).
    const concurrentQuote = `respond ${quote}`;
    for (let slot = 0; slot < 3; slot++) {
      const kind = concurrentKinds[((template - start) % 2) * 3 + slot]!;
      const fields: Partial<Case> = { quote: concurrentQuote, replacement: `respond ${replacement}`, currentVersion: 2 };
      switch (kind) {
        case 'edit-target': Object.assign(fields, { currentBody: render(target('60')), expectedVerdict: 'CONFLICT', expectedBody: null }); break;
        case 'edit-same-block': Object.assign(fields, { currentBody: render(target(days, 'after a second review.')), expectedBody: render(target(nextDays, 'after a second review.')) }); break;
        case 'duplicate-block': Object.assign(fields, { currentBody: render(target() + target()), expectedVerdict: 'AMBIGUOUS', expectedBody: null }); break;
        case 'move-block': Object.assign(fields, { currentBody: render(target(), rich(), repeated(), true), expectedBody: render(target(nextDays), rich(), repeated(), true) }); break;
        case 'delete-target': Object.assign(fields, { currentBody: render(''), expectedVerdict: 'CONFLICT', expectedBody: null }); break;
        case 'insert-phrase': {
          const extra = `<p>Unrelated archive: respond ${quote} for a fictional exercise.</p>`;
          Object.assign(fields, { currentBody: render(target(), rich(), repeated(), false, extra), expectedBody: render(target(nextDays), rich(), repeated(), false, extra) }); break;
        }
      }
      add(kind, fields);
    }
    add('supported-container');
    add('supported-marks-entities-emoji', { quote: `R&D team’s within ${days} days 👍🏽`, replacement: `R&D team’s within ${nextDays} days 👍🏽`, expectedBody: render(target(), rich(nextDays)) });
    add('repeated-chosen-occurrence', { quote: `allow ${days} hours`, occurrence: 1, replacement: `allow ${nextDays} hours`, expectedBody: render(target(), rich(), repeated(nextDays)) });
    const unsupported = (kind: string, selected: string, reason: string) => add(kind, {
      quote: selected, replacement: 'Revised synthetic text', expectedVerdict: 'UNSUPPORTED', expectedReason: reason, expectedBody: null,
    });
    unsupported('inside-code', 'retries=3', 'INSIDE_CODE');
    unsupported('inside-macro', 'Fictional ticket details', 'INSIDE_MACRO');
    unsupported('cross-link', 'the policy page', 'CROSSES_LINK_BOUNDARY');
    if (template % 2 === 0) unsupported('cross-block', 'here. Next', 'CROSSES_BLOCK');
    else unsupported('cross-mention', 'Ask \ufffc today', 'CONTAINS_INLINE_OBJECT');
  }
  return cases;
}

export async function main(args: string[]): Promise<number> {
  if (args.length) throw new Error('usage: bench/generate.ts (regenerates both deterministic splits)');
  await mkdir('bench/corpus', { recursive: true });
  for (const split of ['dev', 'holdout'] as const) {
    const cases = generate(split);
    const data = cases.map(c => JSON.stringify(c)).join('\n') + '\n';
    await writeFile(`bench/corpus/${split}.jsonl`, data);
    if (split === 'holdout') await writeFile('bench/corpus/holdout.sha256', createHash('sha256').update(data).digest('hex') + '\n');
    console.log(`${split}: ${cases.length} cases`);
  }
  return 0;
}
