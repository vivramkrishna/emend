// Creating anchors (composer, agent intake) and exposing page text to agents.

import type { UnsupportedReason } from '../shared/types';
import { sha256Hex, utf8Length } from '../shared/hash';
import { TokenizeError } from './tokenize';
import { OBJECT_CHAR } from './flatten';
import { analyze, checkTarget, diagnoseMissing, findOccurrences, type Doc } from './locate';
import { normalizeText } from './normalize';
import { MAX_PAGE_BYTES } from './plan';

const PICKER_CONTEXT = 50;

export interface OccurrenceView {
  /** 0-based occurrence index (the "occurrence key"). */
  index: number;
  before: string;
  match: string;
  after: string;
  /** The block's element (p, li, td, h2…), to help the author choose. */
  blockTag: string;
  /** Text of the nearest non-empty block before / after, for places whose own block gives no context (list items, cells). */
  prevText?: string;
  nextText?: string;
  unsupported?: UnsupportedReason;
}

function neighbourText(blocks: readonly { text: string }[], from: number, step: -1 | 1): string | undefined {
  for (let i = from + step; i >= 0 && i < blocks.length; i += step) {
    const t = blocks[i]!.text.split(OBJECT_CHAR).join(' ').replace(/\s+/g, ' ').trim();
    if (t) return step < 0 ? t.slice(-PICKER_CONTEXT) : t.slice(0, PICKER_CONTEXT);
  }
  return undefined;
}

export type FindResult =
  | { ok: true; quote: string; occurrences: OccurrenceView[] }
  | { ok: false; error: 'NOT_FOUND'; quote: string; reason?: UnsupportedReason }
  | { ok: false; error: 'EMPTY' }
  | { ok: false; error: 'UNSUPPORTED'; reason: UnsupportedReason };

function load(src: string): Doc | UnsupportedReason {
  if (utf8Length(src) > MAX_PAGE_BYTES) return 'PAGE_TOO_LARGE';
  try {
    return analyze(src);
  } catch (err) {
    if (err instanceof TokenizeError) return 'MALFORMED_STORAGE';
    throw err;
  }
}

/** Where does the selected text occur in the published body? */
export function findForComposer(src: string, selectedText: string): FindResult {
  const quote = normalizeText(selectedText);
  if (quote === '') return { ok: false, error: 'EMPTY' };
  const doc = load(src);
  if (typeof doc === 'string') return { ok: false, error: 'UNSUPPORTED', reason: doc };
  const occ = findOccurrences(doc, quote);
  if (occ.length === 0) return { ok: false, error: 'NOT_FOUND', quote, reason: diagnoseMissing(doc, quote) ?? undefined };
  const occurrences = occ.map((o, index) => {
    const block = doc.flat.blocks[o.block]!;
    const unsupported = checkTarget(doc, o, undefined, true) ?? undefined;
    return {
      index,
      before: block.text.slice(Math.max(0, o.dStart - PICKER_CONTEXT), o.dStart),
      match: block.text.slice(o.dStart, o.dEnd),
      after: block.text.slice(o.dEnd, o.dEnd + PICKER_CONTEXT),
      blockTag: block.tag,
      prevText: neighbourText(doc.flat.blocks, o.block, -1),
      nextText: neighbourText(doc.flat.blocks, o.block, 1),
      unsupported,
    };
  });
  return { ok: true, quote, occurrences };
}

export interface NewAnchor {
  quote: string;
  quoteHash: string;
  prefix: string;
  suffix: string;
  occurrenceIndex: number;
  occurrenceCount: number;
  baseVersion: number;
}

export type AnchorResult =
  | { ok: true; anchor: NewAnchor }
  | { ok: false; error: 'NOT_FOUND' | 'BAD_OCCURRENCE' | 'AMBIGUOUS'; count?: number; reason?: UnsupportedReason }
  | { ok: false; error: 'UNSUPPORTED'; reason: UnsupportedReason };

/**
 * Anchor `quote` at `occurrence` in the body at `version`. With `occurrence` undefined the quote must be unique
 * (count 1), otherwise AMBIGUOUS is returned with the count so the caller can ask.
 */
export function buildAnchor(src: string, version: number, rawQuote: string, occurrence?: number): AnchorResult {
  const quote = normalizeText(rawQuote);
  if (quote === '') return { ok: false, error: 'NOT_FOUND' };
  const doc = load(src);
  if (typeof doc === 'string') return { ok: false, error: 'UNSUPPORTED', reason: doc };
  const occ = findOccurrences(doc, quote);
  if (occ.length === 0) {
    const reason = diagnoseMissing(doc, quote);
    return reason ? { ok: false, error: 'UNSUPPORTED', reason } : { ok: false, error: 'NOT_FOUND' };
  }
  if (occurrence === undefined) {
    if (occ.length > 1) return { ok: false, error: 'AMBIGUOUS', count: occ.length };
    occurrence = 0;
  }
  if (!Number.isInteger(occurrence) || occurrence < 0 || occurrence >= occ.length) {
    return { ok: false, error: 'BAD_OCCURRENCE', count: occ.length };
  }
  const target = occ[occurrence]!;
  const reason = checkTarget(doc, target, undefined, true);
  if (reason) return { ok: false, error: 'UNSUPPORTED', reason };
  return {
    ok: true,
    anchor: {
      quote,
      quoteHash: sha256Hex(quote),
      prefix: target.prefix,
      suffix: target.suffix,
      occurrenceIndex: occurrence,
      occurrenceCount: occ.length,
      baseVersion: version,
    },
  };
}

/**
 * After Confluence created a highlight: which occurrence of `quote` lies inside the marker `markerRef`?
 * Used to confirm the highlight landed on the occurrence the author chose (spike S4 risk).
 */
export function occurrenceInMarker(
  src: string,
  rawQuote: string,
  markerRef: string,
): { index: number; count: number; prefix: string; suffix: string } | null {
  const quote = normalizeText(rawQuote);
  const doc = load(src);
  if (typeof doc === 'string') return null;
  const markerId = doc.flat.markers.get(markerRef);
  if (markerId === undefined) return null;
  const occ = findOccurrences(doc, quote);
  const index = occ.findIndex((o) => {
    const b = doc.flat.blocks[o.block]!;
    for (let k = o.dStart; k < o.dEnd; k++) if (!b.boundaries[k]!.some((x) => x.id === markerId)) return false;
    return true;
  });
  if (index === -1) return null;
  return { index, count: occ.length, prefix: occ[index]!.prefix, suffix: occ[index]!.suffix };
}

export interface PageTextBlock {
  i: number;
  tag: string;
  text: string;
}

export interface PageText {
  blocks: PageTextBlock[];
  unsupported: { kind: 'code' | 'macro' | 'object'; count: number }[];
  error?: UnsupportedReason;
}

/** Editable text blocks for agents. Inline objects show as "[object]"; macro and code contents are summarized. */
export function pageText(src: string): PageText {
  const doc = load(src);
  if (typeof doc === 'string') return { blocks: [], unsupported: [], error: doc };
  const blocks = doc.norm
    .map((n, i) => ({ i, tag: doc.flat.blocks[i]!.tag, text: n.text.split(OBJECT_CHAR).join('[object]').trim() }))
    .filter((b) => b.text !== '');
  const counts = new Map<'code' | 'macro' | 'object', number>();
  for (const o of doc.flat.opaque) counts.set(o.kind, (counts.get(o.kind) ?? 0) + 1);
  return { blocks, unsupported: [...counts].map(([kind, count]) => ({ kind, count })) };
}
