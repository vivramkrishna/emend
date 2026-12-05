// Minimal edits (plan §G.5 refinement, §G.6) and splicing in descending order.

import { escapeText } from './entities';
import { graphemes } from './normalize';
import type { Doc, Occurrence } from './locate';

export interface Edit {
  start: number;
  end: number;
  text: string;
}

export interface EditPlan {
  edits: Edit[];
  /** Decoded-unit range in the block that changes, and its replacement (plain text). */
  dStart: number;
  dEnd: number;
  inserted: string;
  formattingWarning?: string;
}

/**
 * Trim the common prefix/suffix (by grapheme cluster) of the target and the replacement, so the edited range is only
 * the differing core. Then express the change as source edits that only touch text tokens.
 */
export function planEdit(doc: Doc, occ: Occurrence, replacement: string): EditPlan {
  const block = doc.flat.blocks[occ.block]!;
  const norm = doc.norm[occ.block]!;
  const target = norm.text.slice(occ.nStart, occ.nEnd);

  const t = graphemes(target);
  const r = graphemes(replacement);
  let p = 0;
  while (p < t.length && p < r.length && t[p] === r[p]) p++;
  let s = 0;
  while (s < t.length - p && s < r.length - p && t[t.length - 1 - s] === r[r.length - 1 - s]) s++;
  // Never leave an empty target core: an insertion point between two elements is ambiguous.
  if (p + s >= t.length) {
    if (s > 0) s--;
    else p--;
  }
  const units = (xs: string[]) => xs.reduce((n, x) => n + x.length, 0);
  let cs = occ.nStart + units(t.slice(0, p));
  let ce = occ.nEnd - units(t.slice(t.length - s));
  let rs = units(r.slice(0, p));
  let re = replacement.length - units(r.slice(r.length - s));
  // Snap to the block's own cluster boundaries; the trimmed prefix/suffix are identical in both strings.
  while (cs > occ.nStart && norm.clusterStart[cs] !== true) {
    cs--;
    rs--;
  }
  while (ce < occ.nEnd && norm.clusterStart[ce] !== true) {
    ce++;
    re++;
  }
  const inserted = replacement.slice(rs, re);
  const dStart = norm.from[cs]!;
  const dEnd = norm.to[ce - 1]!;

  // One span per text token covered by the change.
  const spans: { tok: number; start: number; end: number; marks: string }[] = [];
  for (let k = dStart; k < dEnd; k++) {
    const tok = block.tok[k]!;
    if (tok < 0) throw new Error('internal: edit range covers a synthetic unit');
    const last = spans[spans.length - 1];
    if (last && last.tok === tok) {
      last.start = Math.min(last.start, block.srcStart[k]!);
      last.end = Math.max(last.end, block.srcEnd[k]!);
    } else {
      spans.push({ tok, start: block.srcStart[k]!, end: block.srcEnd[k]!, marks: block.marks[k]!.join(',') });
    }
  }
  const edits = spans.map((sp, i) => ({ start: sp.start, end: sp.end, text: i === 0 ? escapeText(inserted) : '' }));
  const formattingWarning =
    spans.length > 1 && new Set(spans.map((sp) => sp.marks)).size > 1
      ? 'Formatting inside the change will not be kept; the new text takes the formatting at the start of the change.'
      : undefined;
  return { edits, dStart, dEnd, inserted, formattingWarning };
}

/** Apply non-overlapping edits in descending start order so earlier offsets stay valid. */
export function splice(src: string, edits: readonly Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]!.end > sorted[i - 1]!.start) throw new Error('internal: overlapping edits');
  }
  let out = src;
  for (const e of sorted) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}
