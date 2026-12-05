// Engine table tests (plan §L.1 G-1…G-15, B-1…B-5, §G.12 E1–E7). Expected bodies are written by hand.
import { describe, expect, it } from 'vitest';
import { buildAnchor, findForComposer, pageText, plan, type AnchorInput, type PlanInput } from '../../src/engine';
import { tokenize, TokenizeError } from '../../src/engine/tokenize';

function anchorOf(src: string, version: number, quote: string, occurrence?: number): AnchorInput {
  const r = buildAnchor(src, version, quote, occurrence);
  if (!r.ok) throw new Error(`anchor failed: ${JSON.stringify(r)}`);
  return r.anchor;
}

function one(src: string, version: number, anchor: AnchorInput, replacement: string, id = 's1') {
  const res = plan(src, version, [{ id, anchor, replacement }]);
  return { res, item: res.items[0]! };
}

describe('tokenizer', () => {
  it('round-trips token spans', () => {
    const src = '<p a="x>y" b=\'1/2\'>Hi &amp; <br/>there<!-- c --><![CDATA[<x>]]></p><?pi x?>';
    const toks = tokenize(src);
    expect(toks.map((t) => src.slice(t.start, t.end)).join('')).toBe(src);
  });
  it('rejects unbalanced markup', () => {
    expect(() => tokenize('<p><strong>x</p></strong>')).toThrow(TokenizeError);
    expect(() => tokenize('<p>x')).toThrow(TokenizeError);
    expect(() => tokenize('<p>a < b</p>')).toThrow(TokenizeError);
  });
  it('accepts self-closing ac: tags and void br', () => {
    expect(() => tokenize('<p>a<ac:emoticon ac:name="smile" />b<br>c</p>')).not.toThrow();
  });
});

describe('single suggestions (G-*)', () => {
  it('G-1 plain unique quote: only that substring changes', () => {
    const src = '<h1>Refunds</h1><p>Refunds are accepted within 14 days of purchase.</p>';
    const a = anchorOf(src, 3, 'within 14 days');
    const { res, item } = one(src, 3, a, 'within 30 days');
    expect(item.verdict).toBe('APPLY');
    expect(res.newBody).toBe('<h1>Refunds</h1><p>Refunds are accepted within 30 days of purchase.</p>');
    expect(item.removed).toBe('14');
    expect(item.inserted).toBe('30');
    expect(item.after).toBe('Refunds are accepted within 30 days of purchase.');
  });

  it('G-2/E1 mark-spanning quote: minimized core keeps bold, no warning', () => {
    const src = '<p>Refunds are accepted within <strong>14 days</strong> of purchase.</p>';
    const a = anchorOf(src, 1, 'within 14 days');
    const { res, item } = one(src, 1, a, 'within 30 days');
    expect(res.newBody).toBe('<p>Refunds are accepted within <strong>30 days</strong> of purchase.</p>');
    expect(item.formattingWarning).toBeUndefined();
  });

  it('G-2 mark-spanning change: replacement goes to the first token, warning shown', () => {
    const src = '<p>Refunds are accepted within <strong>14 days</strong> of purchase.</p>';
    const a = anchorOf(src, 1, 'within 14 days');
    const { res, item } = one(src, 1, a, 'inside two weeks');
    // The shared trailing 's' is trimmed from the core, so it keeps its bold.
    expect(res.newBody).toBe('<p>Refunds are accepted inside two week<strong>s</strong> of purchase.</p>');
    expect(item.formattingWarning).toMatch(/Formatting/);
  });

  it('G-3 repeated quote, version unchanged, occurrence 2', () => {
    const src = '<p>Contact support.</p><p>Contact support.</p><p>Contact support.</p>';
    const a = anchorOf(src, 7, 'support', 2);
    const { res } = one(src, 7, a, 'the help desk');
    expect(res.newBody).toBe('<p>Contact support.</p><p>Contact support.</p><p>Contact the help desk.</p>');
  });

  it('G-3 repeated quote without an occurrence is AMBIGUOUS at creation', () => {
    const src = '<p>Contact support.</p><p>Contact support.</p>';
    expect(buildAnchor(src, 1, 'support')).toMatchObject({ ok: false, error: 'AMBIGUOUS', count: 2 });
  });

  it('G-4 repeated quote, version changed, unique context: APPLY', () => {
    const v1 = '<p>Online orders: refund window is 14 days unless noted.</p><p>Shop: refund window is 14 days in store.</p>';
    const a = anchorOf(v1, 1, 'refund window is 14 days', 1);
    const v2 = '<p>New intro.</p>' + v1;
    const { res } = one(v2, 2, a, 'refund window is 30 days');
    expect(res.newBody).toBe(
      '<p>New intro.</p><p>Online orders: refund window is 14 days unless noted.</p><p>Shop: refund window is 30 days in store.</p>',
    );
  });

  it('G-5 duplicated paragraph after proposal: AMBIGUOUS, nothing written', () => {
    const v1 = '<p>A</p><p>Call the desk now.</p><p>B</p>';
    const a = anchorOf(v1, 1, 'desk');
    const v2 = '<p>A</p><p>Call the desk now.</p><p>Call the desk now.</p><p>B</p>';
    const { res, item } = one(v2, 2, a, 'team');
    expect(item.verdict).toBe('AMBIGUOUS');
    expect(item.count).toBe(2);
    expect(res.newBody).toBeUndefined();
  });

  it('G-6 target edited: CONFLICT', () => {
    const v1 = '<p>The timeout is 30 seconds.</p>';
    const a = anchorOf(v1, 1, 'timeout is 30 seconds');
    const { item } = one('<p>The timeout is 60 seconds.</p>', 2, a, 'timeout is 45 seconds');
    expect(item).toMatchObject({ verdict: 'CONFLICT', conflict: 'NOT_FOUND' });
  });

  it('E3 marker text edited: CONFLICT(TEXT_CHANGED) with current text', () => {
    const a = { ...anchorOf('<p>Refunds within 14 days.</p>', 1, 'within 14 days'), markerRef: 'm-1' };
    const v2 = '<p>Refunds <ac:inline-comment-marker ac:ref="m-1">within 21 days</ac:inline-comment-marker>.</p>';
    const { item } = one(v2, 2, a, 'within 30 days');
    expect(item).toMatchObject({ verdict: 'CONFLICT', conflict: 'TEXT_CHANGED', currentText: 'within 21 days' });
  });

  it('path A: own marker located even when the quote repeats elsewhere', () => {
    const v1 = '<p>Pay in 14 days.</p><p>Ship in 14 days.</p>';
    const a = { ...anchorOf(v1, 1, '14 days', 1), markerRef: 'm-2' };
    const v2 = '<p>Pay in 14 days.</p><p>Extra 14 days.</p><p>Ship in <ac:inline-comment-marker ac:ref="m-2">14 days</ac:inline-comment-marker>.</p>';
    const { res } = one(v2, 5, a, '10 days');
    expect(res.newBody).toBe(
      '<p>Pay in 14 days.</p><p>Extra 14 days.</p><p>Ship in <ac:inline-comment-marker ac:ref="m-2">10 days</ac:inline-comment-marker>.</p>',
    );
  });

  it('G-7 target deleted: CONFLICT(NOT_FOUND)', () => {
    const a = anchorOf('<p>Keep this.</p><p>Delete me soon.</p>', 1, 'Delete me');
    expect(one('<p>Keep this.</p>', 2, a, 'Remove me').item).toMatchObject({ verdict: 'CONFLICT', conflict: 'NOT_FOUND' });
  });

  it('G-8 paragraph moved, text identical: APPLY at the new place', () => {
    const v1 = '<p>First para.</p><p>The quick brown fox.</p>';
    const a = anchorOf(v1, 1, 'quick brown');
    const v2 = '<p>The quick brown fox.</p><p>First para.</p>';
    expect(one(v2, 2, a, 'slow red').res.newBody).toBe('<p>The slow red fox.</p><p>First para.</p>');
  });

  it('G-9 ZWJ emoji, skin tone and combining accent via entity', () => {
    const src = '<p>Visit the cafe&#x301; 👍🏽 and the 👩‍👩‍👧 club.</p>';
    const a = anchorOf(src, 1, 'café 👍🏽');
    const { res } = one(src, 1, a, 'bistro 👍🏽');
    expect(res.newBody).toBe('<p>Visit the bistro 👍🏽 and the 👩‍👩‍👧 club.</p>');
    const b = anchorOf(src, 1, '👩‍👩‍👧 club');
    expect(one(src, 1, b, '👩‍👩‍👧 society').res.newBody).toBe('<p>Visit the cafe&#x301; 👍🏽 and the 👩‍👩‍👧 society.</p>');
    // A match may never split a cluster: the bare family member is not a match.
    expect(buildAnchor(src, 1, '👩 club').ok).toBe(false);
  });

  it('G-10/E4 quote inside a code macro or other macro: UNSUPPORTED', () => {
    const src =
      '<p>Intro</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[retries=3]]></ac:plain-text-body></ac:structured-macro>' +
      '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">OPS-1</ac:parameter><ac:rich-text-body><p>Jira text here</p></ac:rich-text-body></ac:structured-macro>';
    expect(buildAnchor(src, 1, 'retries=3')).toMatchObject({ ok: false, reason: 'INSIDE_CODE' });
    expect(buildAnchor(src, 1, 'Jira text')).toMatchObject({ ok: false, reason: 'INSIDE_MACRO' });
    const a: AnchorInput = { quote: 'retries=3', prefix: '', suffix: '', occurrenceIndex: 0, occurrenceCount: 1, baseVersion: 1 };
    expect(one(src, 2, a, 'retries=5').item).toMatchObject({ verdict: 'UNSUPPORTED', reason: 'INSIDE_CODE' });
  });

  it('G-11/E5 crossing a link, a foreign marker, two paragraphs, a mention', () => {
    const link = '<p>see <a href="https://x.test">the policy</a> page</p>';
    expect(buildAnchor(link, 1, 'the policy page')).toMatchObject({ ok: false, reason: 'CROSSES_LINK_BOUNDARY' });
    const inside = anchorOf(link, 1, 'the policy');
    expect(one(link, 1, inside, 'the refund policy').res.newBody).toBe('<p>see <a href="https://x.test">the refund policy</a> page</p>');

    const marker = '<p>a <ac:inline-comment-marker ac:ref="other">b c</ac:inline-comment-marker> d</p>';
    // D-33: a quote may span another highlight; only the change itself must stay on one side of its edges.
    expect(buildAnchor(marker, 1, 'a b').ok).toBe(true);
    expect(one(marker, 1, anchorOf(marker, 1, 'a b'), 'x y').item).toMatchObject({ verdict: 'UNSUPPORTED', reason: 'CROSSES_COMMENT_MARKER' });

    expect(buildAnchor('<p>end one.</p><p>Start two</p>', 1, 'one. Start')).toMatchObject({ ok: false, reason: 'CROSSES_BLOCK' });
    expect(buildAnchor('<p>line one<br/>line two</p>', 1, 'one\nline')).toMatchObject({ ok: false, reason: 'CROSSES_BLOCK' });

    const mention = '<p>Ask <ac:link><ri:user ri:account-id="abc"/></ac:link> today</p>';
    expect(buildAnchor(mention, 1, 'Ask \ufffc today').ok).toBe(false);
  });

  it('G-12 unique quote edited away, then reappears elsewhere: never APPLY', () => {
    const v1 = '<p>Alpha says the limit is five per day for everyone.</p><p>Other text.</p>';
    const a = anchorOf(v1, 1, 'limit is five');
    // Edited away, and a new identical phrase appears elsewhere with different neighbours.
    const v2 = '<p>Alpha says the cap is six per day for everyone.</p><p>Beta: our limit is five maybe.</p>';
    expect(one(v2, 2, a, 'limit is ten').item.verdict).toBe('CONFLICT');
    // Marker lost disables the one-neighbour fallback entirely.
    const withMarker = { ...a, markerRef: 'gone' };
    const v3 = '<p>Alpha says the limit is five, roughly.</p>';
    expect(one(v3, 3, withMarker, 'limit is ten').item.verdict).toBe('CONFLICT');
    // Without a lost marker, one kept neighbour allows APPLY with a warning.
    const r = one(v3, 3, a, 'limit is ten');
    expect(r.item.verdict).toBe('APPLY');
    expect(r.item.warnings).toContain('CONTEXT_CHANGED');
  });

  it('G-13 table cell, info panel and expand body', () => {
    const src =
      '<table><tbody><tr><td>Cell text one</td></tr></tbody></table>' +
      '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Panel words here</p></ac:rich-text-body></ac:structured-macro>' +
      '<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Title param</ac:parameter><ac:rich-text-body><p>Hidden details</p></ac:rich-text-body></ac:structured-macro>';
    const r = plan(src, 1, [
      { id: 'a', anchor: anchorOf(src, 1, 'Cell text'), replacement: 'Cell words' },
      { id: 'b', anchor: anchorOf(src, 1, 'Panel words'), replacement: 'Panel text' },
      { id: 'c', anchor: anchorOf(src, 1, 'Hidden details'), replacement: 'Shown details' },
    ]);
    expect(r.items.map((i) => i.verdict)).toEqual(['APPLY', 'APPLY', 'APPLY']);
    expect(r.newBody).toContain('<td>Cell words one</td>');
    expect(r.newBody).toContain('<p>Panel text here</p>');
    expect(r.newBody).toContain('<p>Shown details</p>');
    expect(r.newBody).toContain('Title param');
    expect(buildAnchor(src, 1, 'Title param').ok).toBe(false);
  });

  it('G-14 NBSP and double spaces: source spaces preserved outside the core', () => {
    const src = '<p>Pay&nbsp;within  14&#160;days, please.</p>';
    const a = anchorOf(src, 1, 'Pay within 14 days');
    expect(one(src, 1, a, 'Pay within 30 days').res.newBody).toBe('<p>Pay&nbsp;within  30&#160;days, please.</p>');
  });

  it('G-15/E7 malformed storage and pages over 1 MiB', () => {
    const a: AnchorInput = { quote: 'x', prefix: '', suffix: '', occurrenceIndex: 0, occurrenceCount: 1, baseVersion: 1 };
    expect(one('<p>x</strong>', 1, a, 'y').item).toMatchObject({ verdict: 'UNSUPPORTED', reason: 'MALFORMED_STORAGE' });
    const big = '<p>' + 'x'.repeat(1024 * 1024) + '</p>';
    expect(one(big, 1, a, 'y').item).toMatchObject({ verdict: 'UNSUPPORTED', reason: 'PAGE_TOO_LARGE' });
  });

  it('X-1 replacement markup is escaped, never interpreted', () => {
    const src = '<p>Hello world</p>';
    const { res } = one(src, 1, anchorOf(src, 1, 'world'), '<ac:structured-macro ac:name="x"/> & co');
    expect(res.newBody).toBe('<p>Hello &lt;ac:structured-macro ac:name="x"/&gt; &amp; co</p>');
  });

  it('deletion (empty replacement) and insertion', () => {
    const src = '<p>Refunds within 14 days.</p>';
    expect(one(src, 1, anchorOf(src, 1, 'within 14 days'), 'within 14 business days').res.newBody).toBe(
      '<p>Refunds within 14 business days.</p>',
    );
    const r = one(src, 1, anchorOf(src, 1, 'Refunds within 14 days.'), '');
    expect(r.res.newBody).toBe('<p></p>');
    expect(r.item.warnings).toContain('EMPTIES_BLOCK');
  });

  it('entities in the source stay intact around the change', () => {
    const src = '<p>R&amp;D &lsquo;team&rsquo; owns this</p>';
    const a = anchorOf(src, 1, 'R&D ‘team’ owns');
    expect(one(src, 1, a, 'R&D ‘team’ leads').res.newBody).toBe('<p>R&amp;D &lsquo;team&rsquo; leads this</p>');
  });

  it('no quote/dash folding: straight apostrophe does not match a curly one', () => {
    expect(buildAnchor('<p>Don’t stop</p>', 1, "Don't stop").ok).toBe(false);
  });
});

describe('batch (B-*)', () => {
  const src = '<p>One two three four five.</p><p>Six seven eight.</p>';

  it('B-1 two non-overlapping: one body, both applied', () => {
    const r = plan(src, 1, [
      { id: 'a', anchor: anchorOf(src, 1, 'two'), replacement: '2' },
      { id: 'b', anchor: anchorOf(src, 1, 'seven'), replacement: '7' },
    ]);
    expect(r.newBody).toBe('<p>One 2 three four five.</p><p>Six 7 eight.</p>');
    expect(r.items.find((i) => i.suggestionId === 'a')!.after).toBe('One 2 three four five.');
  });

  it('B-2 overlapping: both CONFLICT(OVERLAP), nothing written', () => {
    const r = plan(src, 1, [
      { id: 'a', anchor: anchorOf(src, 1, 'two three'), replacement: 'x' },
      { id: 'b', anchor: anchorOf(src, 1, 'three four'), replacement: 'y' },
    ]);
    expect(r.items.map((i) => i.conflict)).toEqual(['OVERLAP', 'OVERLAP']);
    expect(r.newBody).toBeUndefined();
  });

  it('B-2 touching ranges in one block also overlap', () => {
    const r = plan(src, 1, [
      { id: 'a', anchor: anchorOf(src, 1, 'One tw'), replacement: 'x' },
      { id: 'b', anchor: anchorOf(src, 1, 'o three'), replacement: 'y' },
    ]);
    expect(r.items.every((i) => i.conflict === 'OVERLAP')).toBe(true);
  });

  it('B-3 mixed valid and stale: only APPLY items are written', () => {
    const stale: AnchorInput = { ...anchorOf(src, 1, 'eight'), quote: 'nine', quoteHash: '' } as AnchorInput;
    const r = plan(src, 2, [
      { id: 'a', anchor: anchorOf(src, 1, 'four'), replacement: '4' },
      { id: 'b', anchor: stale, replacement: '9' },
    ]);
    expect(r.items.map((i) => i.verdict)).toEqual(['APPLY', 'CONFLICT']);
    expect(r.newBody).toBe('<p>One two three 4 five.</p><p>Six seven eight.</p>');
  });

  it('B-4 25 items in one block: offsets correct', () => {
    const words = Array.from({ length: 25 }, (_, i) => `w${String(i).padStart(2, '0')}`);
    const body = `<p>${words.join(' ')}</p>`;
    const inputs: PlanInput[] = words.map((w, i) => ({ id: `s${i}`, anchor: anchorOf(body, 1, w), replacement: w.toUpperCase() }));
    const r = plan(body, 1, inputs);
    expect(r.newBody).toBe(`<p>${words.map((w) => w.toUpperCase()).join(' ')}</p>`);
  });
});

describe('composer and agent helpers', () => {
  it('lists occurrences with context and tags', () => {
    const src = '<p>Returns: the refund window is 14 days for all.</p><li>FAQ: refund window is 14 days.</li>';
    const r = findForComposer(src, '  refund window is 14 days ');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.occurrences).toHaveLength(2);
      expect(r.occurrences[1]).toMatchObject({ index: 1, before: 'FAQ: ', match: 'refund window is 14 days', blockTag: 'li' });
    }
  });
  it('gives the neighbouring block text so identical list items can be told apart', () => {
    const src = '<p>Steps for refunds:</p><ul><li>Check.</li><li>Check.</li></ul><p>Then close the ticket.</p>';
    const r = findForComposer(src, 'Check.');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.occurrences.map((o) => [o.prevText, o.nextText])).toEqual([
        ['Steps for refunds:', 'Check.'],
        ['Check.', 'Then close the ticket.'],
      ]);
    }
  });
  it('reports not found with a reason', () => {
    expect(findForComposer('<p>a <a href="x">b</a></p>', 'zzz')).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });
  it('pageText exposes blocks and summarizes opaque content', () => {
    const src = '<p>Hi <ac:emoticon ac:name="smile"/> there</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[x]]></ac:plain-text-body></ac:structured-macro>';
    const t = pageText(src);
    expect(t.blocks).toEqual([{ i: 0, tag: 'p', text: 'Hi [object] there' }]);
    expect(t.unsupported).toEqual([{ kind: 'code', count: 1 }]);
  });
});

describe('canonical storage hash (S1)', () => {
  it('ignores attribute order and tag whitespace but not text, names or values', async () => {
    const { storageHash } = await import('../../src/engine');
    const a = '<ac:structured-macro ac:macro-id="x" ac:name="info"><p>Hi &amp; bye</p></ac:structured-macro>';
    expect(storageHash(a)).toBe(storageHash('<ac:structured-macro  ac:name="info" ac:macro-id="x" ><p>Hi &amp; bye</p></ac:structured-macro>'));
    expect(storageHash(a)).not.toBe(storageHash(a.replace('Hi', 'Ho')));
    expect(storageHash(a)).not.toBe(storageHash(a.replace('info', 'note')));
    expect(storageHash(a)).not.toBe(storageHash(a.replace(' ac:macro-id="x"', '')));
  });
});

describe('preview display (live finding, 4 Dec)', () => {
  it('shows whole words while the write stays minimal', () => {
    const src = '<p>Retries happen <strong>three times</strong> with backoff.</p>';
    const { res, item } = one(src, 1, anchorOf(src, 1, 'three times'), 'five times');
    expect(item).toMatchObject({ verdict: 'APPLY', removed: 'three', inserted: 'five' });
    expect(res.newBody).toBe('<p>Retries happen <strong>five times</strong> with backoff.</p>');
  });
});

describe('D-33 quotes that span another highlight', () => {
  const src = '<p>The <ac:inline-comment-marker ac:ref="m-9">gateway timeout</ac:inline-comment-marker> is 30 seconds.</p>';

  it('applies a change outside the highlight and keeps the highlight intact', () => {
    const { res, item } = one(src, 1, anchorOf(src, 1, 'The gateway timeout is 30 seconds.'), 'The gateway timeout is 60 seconds.');
    expect(item).toMatchObject({ verdict: 'APPLY', removed: '30', inserted: '60' });
    expect(res.newBody).toBe('<p>The <ac:inline-comment-marker ac:ref="m-9">gateway timeout</ac:inline-comment-marker> is 60 seconds.</p>');
  });

  it('applies a change wholly inside the other highlight', () => {
    const { res, item } = one(src, 1, anchorOf(src, 1, 'The gateway timeout is'), 'The Gateway timeout is');
    expect(item.verdict).toBe('APPLY');
    expect(res.newBody).toBe('<p>The <ac:inline-comment-marker ac:ref="m-9">Gateway timeout</ac:inline-comment-marker> is 30 seconds.</p>');
  });

  it('refuses a change that straddles the highlight edge', () => {
    const { res, item } = one(src, 1, anchorOf(src, 1, 'The gateway timeout'), 'A proxy wait');
    expect(item).toMatchObject({ verdict: 'UNSUPPORTED', reason: 'CROSSES_COMMENT_MARKER' });
    expect(res.newBody).toBeUndefined();
  });

  it('still refuses a quote that crosses a link edge', () => {
    const link = '<p>See <a href="https://x.test">the policy</a> page today.</p>';
    expect(buildAnchor(link, 1, 'the policy page today')).toMatchObject({ ok: false, reason: 'CROSSES_LINK_BOUNDARY' });
  });

  it('the composer offers the spanning quote', () => {
    const f = findForComposer(src, 'The gateway timeout is 30 seconds.');
    expect(f.ok && f.occurrences.length).toBe(1);
  });
});

describe('D-34 live finding: Confluence splits a highlight that overlaps another', () => {
  // Storage as Confluence wrote it on 4 Dec: our marker m-new split into three pieces around m-old.
  const src =
    '<p><ac:inline-comment-marker ac:ref="m-new">Online orders: the </ac:inline-comment-marker>' +
    '<ac:inline-comment-marker ac:ref="m-old"><ac:inline-comment-marker ac:ref="m-new">refund window is 21 days</ac:inline-comment-marker></ac:inline-comment-marker>' +
    '<ac:inline-comment-marker ac:ref="m-new"> unless the product page says otherwise.</ac:inline-comment-marker></p>';
  const quote = 'Online orders: the refund window is 21 days unless the product page says otherwise.';

  it('locates the suggestion by its split marker and applies only the changed word', () => {
    const a = { ...anchorOf(src, 6, quote), markerRef: 'm-new', anchoredVersion: 6 };
    const { res, item } = one(src, 6, a, quote.replace('says', 'states'));
    expect(item).toMatchObject({ verdict: 'APPLY', removed: 'says', inserted: 'states' });
    expect(res.newBody).toBe(src.replace('says otherwise', 'states otherwise'));
  });

  it('still finds it after the page moves on (path A by marker)', () => {
    const a = { ...anchorOf(src, 6, quote), markerRef: 'm-new', anchoredVersion: 6 };
    const v7 = '<p>Intro added.</p>' + src;
    expect(one(v7, 7, a, quote.replace('says', 'states')).item.verdict).toBe('APPLY');
  });

  it('reports the edit inside the split marker as text changed', () => {
    const a = { ...anchorOf(src, 6, quote), markerRef: 'm-new', anchoredVersion: 6 };
    const v7 = src.replace('21 days', '30 days');
    expect(one(v7, 7, a, quote.replace('says', 'states')).item).toMatchObject({ verdict: 'CONFLICT', conflict: 'TEXT_CHANGED' });
  });
});

