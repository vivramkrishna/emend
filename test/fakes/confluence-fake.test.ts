import { beforeEach, describe, expect, it } from 'vitest';
import { world } from './confluence';

let w: ReturnType<typeof world>;

beforeEach(() => {
  w = world();
  w.confluence.viewers.add('author').add('reviewer');
});

const marker = (ref: string, text: string) => `<ac:inline-comment-marker ac:ref="${ref}">${text}</ac:inline-comment-marker>`;

async function highlight(pageId: string, textSelection: string, textSelectionMatchIndex = 0) {
  return w.confluence.requester('author')('/wiki/api/v2/inline-comments', {
    method: 'POST',
    body: JSON.stringify({
      pageId,
      body: { representation: 'storage', value: '<p>A comment</p>' },
      inlineCommentProperties: { textSelection, textSelectionMatchIndex },
    }),
  });
}

async function createHighlight(pageId: string, selection: string, index = 0) {
  const response = await highlight(pageId, selection, index);
  expect(response.status).toBe(200);
  return await response.json() as { id: string; properties: { inlineMarkerRef: string } };
}

function reply(parentCommentId: string) {
  return w.confluence.requester('reviewer')('/wiki/api/v2/inline-comments', {
    method: 'POST',
    body: JSON.stringify({ parentCommentId, body: { representation: 'storage', value: '<p>A reply</p>' } }),
  });
}

describe('FakeConfluence highlights', () => {
  it('keeps the exact single-marker output for a plain selection', async () => {
    const page = w.confluence.addPage({ body: '<p>a b c</p>' });
    const { properties } = await createHighlight(page.id, 'b');
    expect(w.confluence.current(page.id).body).toBe(`<p>a ${marker(properties.inlineMarkerRef, 'b')} c</p>`);
  });

  it.each(['a b', 'b c d', 'a b c d'])('splits overlapping selection %s at marker boundaries using the same ref', async (selection) => {
    const page = w.confluence.addPage({ body: `<p>a ${marker('X', 'b c')} d</p>` });
    const { properties: { inlineMarkerRef: ref } } = await createHighlight(page.id, selection);
    const expected: Record<string, string> = {
      'a b': `<p>${marker(ref, 'a ')}${marker('X', `${marker(ref, 'b')} c`)} d</p>`,
      'b c d': `<p>a ${marker('X', marker(ref, 'b c'))}${marker(ref, ' d')}</p>`,
      'a b c d': `<p>${marker(ref, 'a ')}${marker('X', marker(ref, 'b c'))}${marker(ref, ' d')}</p>`,
    };
    const storage = w.confluence.current(page.id).body;
    expect(storage).toBe(expected[selection]);
    const stack: string[] = [];
    for (const tag of storage.matchAll(/<(\/)?(p|ac:inline-comment-marker)\b[^>]*>/g)) {
      if (tag[1]) expect(stack.pop()).toBe(tag[2]);
      else stack.push(tag[2]!);
    }
    expect(stack).toEqual([]);
  });

  it('places a selection inside strong without changing its tags or attributes', async () => {
    const page = w.confluence.addPage({ body: '<p><strong title="b > a">a b c</strong></p>' });
    const { properties } = await createHighlight(page.id, 'b');
    expect(w.confluence.current(page.id).body).toBe(`<p><strong title="b > a">a ${marker(properties.inlineMarkerRef, 'b')} c</strong></p>`);
  });

  it('decodes the five supported entities and preserves their raw references across tags', async () => {
    const page = w.confluence.addPage({ body: '<p>a &amp;<strong>&lt;&gt;&quot;&#39;</strong> z</p>' });
    const { properties: { inlineMarkerRef: ref } } = await createHighlight(page.id, '&<>"\'');
    expect(w.confluence.current(page.id).body).toBe(`<p>a ${marker(ref, '&amp;')}<strong>${marker(ref, '&lt;&gt;&quot;&#39;')}</strong> z</p>`);
  });

  it('does not recursively decode entities', async () => {
    const page = w.confluence.addPage({ body: '<p>&amp;lt;</p>' });
    const { properties } = await createHighlight(page.id, '&lt;');
    expect(w.confluence.current(page.id).body).toBe(`<p>${marker(properties.inlineMarkerRef, '&amp;lt;')}</p>`);
  });

  it.each([false, true])('uses the nth visible occurrence with misplaceHighlight=%s', async (misplace) => {
    const page = w.confluence.addPage({ body: '<p title="a b">a <strong>b</strong> / a b / a b</p>' });
    w.confluence.misplaceHighlight = misplace;
    const { properties: { inlineMarkerRef: ref } } = await createHighlight(page.id, 'a b', 1);
    expect(w.confluence.current(page.id).body).toBe(misplace
      ? `<p title="a b">a <strong>b</strong> / a b / ${marker(ref, 'a b')}</p>`
      : `<p title="a b">a <strong>b</strong> / ${marker(ref, 'a b')} / a b</p>`);
  });

  it('returns 400 without modifying storage when the selection is absent', async () => {
    const page = w.confluence.addPage({ body: '<p title="absent">text</p>' });
    expect((await highlight(page.id, 'absent')).status).toBe(400);
    expect(w.confluence.current(page.id).body).toBe('<p title="absent">text</p>');
    expect(w.confluence.comments.size).toBe(0);
  });
});

describe('FakeConfluence replies', () => {
  it('stores replies with unique ids and the requesting user without changing page versions or storage', async () => {
    const page = w.confluence.addPage({ body: '<p>text</p>' });
    const parent = await createHighlight(page.id, 'text');
    const before = structuredClone(page.versions);
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const response = await reply(parent.id);
      expect(response.status).toBe(200);
      const result = await response.json() as { id: string };
      expect(result).toEqual({ id: expect.any(String), version: { number: 1 } });
      ids.push(result.id);
    }
    expect(new Set([parent.id, ...ids]).size).toBe(3);
    expect(w.confluence.replies).toEqual(ids.map((id) => ({ id, parentId: parent.id, body: '<p>A reply</p>', user: 'reviewer' })));
    expect(page.versions).toEqual(before);
    expect(w.confluence.comments.size).toBe(1);
  });

  it('returns 404 for an unknown parent without storing a reply', async () => {
    expect((await reply('unknown')).status).toBe(404);
    expect(w.confluence.replies).toEqual([]);
  });

  it('returns 500 with failReply enabled without storing a reply or changing the page', async () => {
    const page = w.confluence.addPage({ body: '<p>text</p>' });
    const parent = await createHighlight(page.id, 'text');
    const before = structuredClone(page.versions);
    w.confluence.failReply = true;
    expect((await reply(parent.id)).status).toBe(500);
    expect(w.confluence.replies).toEqual([]);
    expect(page.versions).toEqual(before);
  });
});
