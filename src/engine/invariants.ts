// Invariant I-1 (plan §G.11): every byte outside the edited text spans is unchanged, and every edit lies inside one
// text token. Checked before every PUT; a failure aborts the write.

import { tokenize, type Token } from './tokenize';
import type { Edit } from './splice';

export class InvariantError extends Error {
  constructor(message: string) {
    super(`I-1 violated: ${message}`);
    this.name = 'InvariantError';
  }
}

export function verifyUnrelatedPreserved(src: string, newSrc: string, edits: readonly Edit[]): void {
  const sorted = [...edits].sort((a, b) => a.start - b.start);
  const srcTokens = tokenize(src);

  // Each edit lies inside a single text token of the original.
  for (const e of sorted) {
    if (e.start > e.end) throw new InvariantError('negative edit range');
    const tok = srcTokens.find((t) => t.start <= e.start && e.end <= t.end);
    if (!tok || tok.kind !== 'text') throw new InvariantError('edit outside a text token');
    if (/[<>]/.test(e.text) || /&(?!amp;|lt;|gt;)/.test(e.text)) throw new InvariantError('unescaped markup in edit');
  }

  // newSrc == gap0 + text0 + gap1 + text1 + ... + tail, where the gaps are the original bytes.
  let pos = 0;
  let pos2 = 0;
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i]!;
    if (i > 0 && e.start < sorted[i - 1]!.end) throw new InvariantError('overlapping edits');
    const gap = src.slice(pos, e.start);
    if (!newSrc.startsWith(gap, pos2)) throw new InvariantError('bytes outside the edits changed');
    pos2 += gap.length;
    if (!newSrc.startsWith(e.text, pos2)) throw new InvariantError('replacement text misplaced');
    pos2 += e.text.length;
    pos = e.end;
  }
  const tail = src.slice(pos);
  if (newSrc.length !== pos2 + tail.length || !newSrc.startsWith(tail, pos2)) throw new InvariantError('tail changed');

  // Every tag, comment, CDATA section and processing instruction is byte-identical and in the same order.
  const markup = (s: string, ts: Token[]) => ts.filter((t) => t.kind !== 'text').map((t) => s.slice(t.start, t.end));
  const a = markup(src, srcTokens);
  const b = markup(newSrc, tokenize(newSrc));
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) throw new InvariantError('markup changed');
}
