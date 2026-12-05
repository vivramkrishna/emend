// Labels for "which place?" choices (composer, re-anchor, revert). Pure, so it is unit-tested.

import { clipEnd, clipStart } from './diff';

export interface PlaceLike {
  index: number;
  before: string;
  match: string;
  after: string;
  blockTag?: string;
  prevText?: string;
  nextText?: string;
}

const KIND: Record<string, string> = { li: 'List item', td: 'Table cell', th: 'Table header', h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', h5: 'Heading', h6: 'Heading', blockquote: 'Quote' };

/** Below this much context inside the block, the neighbouring block is shown so identical places can be told apart. */
const THIN_CONTEXT = 12;

export function placeLabel(o: PlaceLike, unsupportedNote?: string): string {
  const before = clipStart(o.before, 40);
  const after = clipEnd(o.after, 40);
  const kind = o.blockTag ? KIND[o.blockTag] : undefined;
  let label = `${o.index + 1}. ${kind ? `${kind}: ` : ''}${before.trim() ? (before.startsWith('…') ? before : `…${before}`) : ''}[${o.match}]${after.trim() ? (after.endsWith('…') ? after : `${after}…`) : ''}`;
  if (o.before.trim().length + o.after.trim().length < THIN_CONTEXT) {
    if (o.prevText) label += ` — after “${clipStart(o.prevText, 32)}”`;
    else if (o.nextText) label += ` — before “${clipEnd(o.nextText, 32)}”`;
  }
  return unsupportedNote ? `${label} (can’t be used: ${unsupportedNote})` : label;
}
