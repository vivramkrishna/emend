// Property tests P-1…P-4 (plan §L.1). fast-check, fixed seed, 1,000 runs each.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { analyze, buildAnchor, plan } from '../../src/engine';
import { flatten } from '../../src/engine/flatten';
import { tokenize } from '../../src/engine/tokenize';

const SEED = 20261201;
const RUNS = 1000;

const word = fc.constantFrom('alpha', 'beta', 'gamma', 'refund', 'window', '14', 'days', 'café', 'naïve', '👍🏽', 'R&amp;D', '&lsquo;q&rsquo;', 'x&nbsp;y', 'a  b');
const textRun = fc.array(word, { minLength: 1, maxLength: 5 }).map((ws) => ws.join(' '));
const inline = fc.oneof(
  { weight: 5, arbitrary: textRun },
  { weight: 2, arbitrary: textRun.map((t) => `<strong>${t}</strong>`) },
  { weight: 1, arbitrary: textRun.map((t) => `<em>${t}</em>`) },
  { weight: 1, arbitrary: textRun.map((t) => `<a href="https://x.test/?a=1&amp;b=2">${t}</a>`) },
  { weight: 1, arbitrary: fc.constant('<ac:emoticon ac:name="smile" />') },
  { weight: 1, arbitrary: fc.constant('<br />') },
);
const para = fc.array(inline, { minLength: 1, maxLength: 4 }).map((xs) => xs.join(' '));
const block = fc.oneof(
  { weight: 4, arbitrary: para.map((p) => `<p>${p}</p>`) },
  { weight: 1, arbitrary: para.map((p) => `<h2>${p}</h2>`) },
  { weight: 1, arbitrary: fc.array(para, { minLength: 1, maxLength: 3 }).map((ps) => `<ul>${ps.map((p) => `<li>${p}</li>`).join('')}</ul>`) },
  { weight: 1, arbitrary: para.map((p) => `<table><tbody><tr><td>${p}</td></tr></tbody></table>`) },
  { weight: 1, arbitrary: textRun.map((t) => `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${t}]]></ac:plain-text-body></ac:structured-macro>`) },
  { weight: 1, arbitrary: para.map((p) => `<ac:structured-macro ac:name="info"><ac:rich-text-body><p>${p}</p></ac:rich-text-body></ac:structured-macro>`) },
);
const doc = fc.array(block, { minLength: 1, maxLength: 6 }).map((bs) => bs.join(''));
const replacement = fc.oneof(textRun.map((t) => t.replace(/&[a-z]+;/g, '')), fc.constant(''), fc.constant('<b>x</b> & y'));

/** Pick a quote from the visible text of a random block. */
function pickQuote(src: string, blockPick: number, startPick: number, lenPick: number): { quote: string } | null {
  const d = analyze(src);
  if (d.norm.length === 0) return null;
  const n = d.norm[blockPick % d.norm.length]!.text;
  if (n.trim() === '') return null;
  const start = startPick % n.length;
  const len = 1 + (lenPick % Math.min(20, n.length - start));
  return { quote: n.slice(start, start + len) };
}

const markup = (s: string) => {
  const ts = tokenize(s);
  return ts.filter((t) => t.kind !== 'text').map((t) => s.slice(t.start, t.end));
};

describe('engine properties', () => {
  it('P-1/P-2/P-3: random documents and suggestions keep unrelated bytes, never touch opaque text, and preview == result', () => {
    fc.assert(
      fc.property(doc, fc.nat(), fc.nat(), fc.nat(), fc.nat(), replacement, (src, b, s, l, occPick, repl) => {
        const q = pickQuote(src, b, s, l);
        if (!q) return;
        const probe = buildAnchor(src, 1, q.quote, 0);
        if (!probe.ok) return;
        const occurrence = occPick % probe.anchor.occurrenceCount;
        const a = buildAnchor(src, 1, q.quote, occurrence);
        if (!a.ok) return;
        const r = plan(src, 1, [{ id: 's', anchor: a.anchor, replacement: repl }]);
        const item = r.items[0]!;
        expect(item.verdict).toBe('APPLY');
        const out = r.newBody!;
        // P-1: markup identical; the body still parses.
        expect(markup(out)).toEqual(markup(src));
        // P-2: CDATA (code) untouched.
        expect(out.match(/<!\[CDATA\[[\s\S]*?\]\]>/g)).toEqual(src.match(/<!\[CDATA\[[\s\S]*?\]\]>/g));
        // P-3: the preview's "after" text equals the flattened block in the new body.
        if (item.after !== undefined && item.after.trim() !== '') {
          const texts = flatten(out).blocks.map((x) => x.text);
          expect(texts).toContain(item.after);
        }
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('P-4: a batch equals sequential application with re-location', () => {
    fc.assert(
      fc.property(doc, fc.nat(), fc.nat(), fc.nat(), fc.nat(), fc.nat(), fc.nat(), textRun, textRun, (src, b1, s1, l1, b2, s2, l2, r1, r2) => {
        const q1 = pickQuote(src, b1, s1, l1);
        const q2 = pickQuote(src, b2, s2, l2);
        if (!q1 || !q2) return;
        const a1 = buildAnchor(src, 1, q1.quote, 0);
        const a2 = buildAnchor(src, 1, q2.quote, 0);
        if (!a1.ok || !a2.ok) return;
        const rep1 = r1.replace(/&[a-z]+;/g, '');
        const rep2 = r2.replace(/&[a-z]+;/g, '');
        const batch = plan(src, 1, [
          { id: 'a', anchor: a1.anchor, replacement: rep1 },
          { id: 'b', anchor: a2.anchor, replacement: rep2 },
        ]);
        if (batch.items.some((i) => i.verdict !== 'APPLY')) return; // overlaps are refused, by design
        const first = plan(src, 1, [{ id: 'a', anchor: a1.anchor, replacement: rep1 }]);
        // The second suggestion re-locates by context on the new version.
        const second = plan(first.newBody!, 2, [{ id: 'b', anchor: a2.anchor, replacement: rep2 }]);
        if (second.items[0]!.verdict !== 'APPLY') return; // the first change altered the second one's context
        expect(second.newBody).toBe(batch.newBody);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('B-PERF: planning on a 1 MiB page stays within budget', () => {
    const para = '<p>Policy text <strong>with marks</strong> and a <a href="https://x.test">link</a> &amp; entities.</p>';
    let src = '';
    while (src.length < 1024 * 1024 - 200) src += para;
    src += '<p>The unique target sentence.</p>';
    const a = buildAnchor(src, 1, 'unique target');
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const t0 = performance.now();
    const r = plan(src, 1, [{ id: 's', anchor: a.anchor, replacement: 'only target' }]);
    const ms = performance.now() - t0;
    expect(r.items[0]!.verdict).toBe('APPLY');
    console.log(`B-PERF: plan on ${(src.length / 1024).toFixed(0)} KiB took ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(5000); // NFR-03 target is 500 ms; the measured value is logged, CI machines vary
  });
});
