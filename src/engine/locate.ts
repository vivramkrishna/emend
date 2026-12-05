// Locating a suggestion's target and choosing the verdict (plan §G.4).

import type { ConflictReason, UnsupportedReason } from '../shared/types';
import { BREAK_CHAR, flatten, OBJECT_CHAR, type Block, type Flat } from './flatten';
import { normalizeText, normalizeWithMap, type Normalized } from './normalize';

export const CONTEXT_CHARS = 40;

export interface Doc {
  flat: Flat;
  norm: Normalized[];
}

export interface Occurrence {
  block: number;
  /** Normalized range in the block. */
  nStart: number;
  nEnd: number;
  /** Decoded-unit range in the block. */
  dStart: number;
  dEnd: number;
  /** Source range of the whole match. */
  srcStart: number;
  srcEnd: number;
  prefix: string;
  suffix: string;
}

/** What the engine needs from a stored anchor. */
export interface AnchorInput {
  quote: string;
  prefix: string;
  suffix: string;
  occurrenceIndex: number;
  occurrenceCount: number;
  baseVersion: number;
  anchoredVersion?: number;
  markerRef?: string;
}

export type LocateResult =
  | { verdict: 'APPLY'; occ: Occurrence; warnings: string[]; ownMarker?: number }
  | { verdict: 'CONFLICT'; conflict: ConflictReason; currentText?: string }
  | { verdict: 'AMBIGUOUS'; count: number }
  | { verdict: 'UNSUPPORTED'; reason: UnsupportedReason };

/** Throws TokenizeError on malformed storage. */
export function analyze(src: string): Doc {
  const flat = flatten(src);
  return { flat, norm: flat.blocks.map((b) => normalizeWithMap(b.text)) };
}

export function findOccurrences(doc: Doc, quote: string): Occurrence[] {
  const result: Occurrence[] = [];
  if (quote.length === 0) return result;
  doc.norm.forEach((norm, blockIdx) => {
    const block = doc.flat.blocks[blockIdx]!;
    let from = 0;
    for (;;) {
      const at = norm.text.indexOf(quote, from);
      if (at === -1) break;
      const end = at + quote.length;
      const aligned = norm.clusterStart[at] === true && (end === norm.text.length || norm.clusterStart[end] === true);
      if (!aligned) {
        from = at + 1;
        continue;
      }
      result.push(makeOccurrence(block, norm, blockIdx, at, end));
      from = end;
    }
  });
  return result;
}

function makeOccurrence(block: Block, norm: Normalized, blockIdx: number, nStart: number, nEnd: number): Occurrence {
  const dStart = norm.from[nStart]!;
  const dEnd = norm.to[nEnd - 1]!;
  return {
    block: blockIdx,
    nStart,
    nEnd,
    dStart,
    dEnd,
    srcStart: block.srcStart[dStart]!,
    srcEnd: block.srcEnd[dEnd - 1]!,
    prefix: norm.text.slice(Math.max(0, nStart - CONTEXT_CHARS), nStart),
    suffix: norm.text.slice(nEnd, nEnd + CONTEXT_CHARS),
  };
}

/**
 * Reasons a located target can't be edited safely, or null. `ownMarker` is exempt from the boundary rule.
 * With `allowCommentMarkers`, a quote may span other inline-comment markers (agents quote whole sentences,
 * live LT-22); the plan then requires the minimized edit itself to stay on one side of every marker edge
 * (`editCrossesMarker`). Link edges are never allowed.
 */
export function checkTarget(doc: Doc, occ: Occurrence, ownMarker?: number, allowCommentMarkers = false): UnsupportedReason | null {
  const block = doc.flat.blocks[occ.block]!;
  const text = block.text.slice(occ.dStart, occ.dEnd);
  if (text.includes(BREAK_CHAR)) return 'CROSSES_BLOCK';
  if (text.includes(OBJECT_CHAR)) return 'CONTAINS_INLINE_OBJECT';
  const ids = (k: number) => block.boundaries[k]!.filter((b) => b.id !== ownMarker);
  const first = ids(occ.dStart);
  const firstKey = first.map((b) => b.id).join(',');
  for (let k = occ.dStart + 1; k < occ.dEnd; k++) {
    const here = ids(k);
    if (here.map((b) => b.id).join(',') === firstKey) continue;
    const firstIds = new Set(first.map((b) => b.id));
    const hereIds = new Set(here.map((b) => b.id));
    const differing = [...first.filter((b) => !hereIds.has(b.id)), ...here.filter((b) => !firstIds.has(b.id))];
    if (differing.length === 0) continue; // same markers, nested in a different order (split highlights)
    if (differing.some((b) => b.kind === 'link')) return 'CROSSES_LINK_BOUNDARY';
    if (!allowCommentMarkers) return 'CROSSES_COMMENT_MARKER';
  }
  return null;
}

/** Does the display range [dStart, dEnd) straddle the edge of any inline-comment marker other than `ownMarker`? */
export function editCrossesMarker(doc: Doc, blockIndex: number, dStart: number, dEnd: number, ownMarker?: number): boolean {
  const block = doc.flat.blocks[blockIndex]!;
  const key = (k: number) =>
    block.boundaries[k]!
      .filter((b) => b.id !== ownMarker)
      .map((b) => b.id)
      .sort((x, y) => x - y)
      .join(',');
  const first = key(dStart);
  for (let k = dStart + 1; k < dEnd; k++) if (key(k) !== first) return true;
  return false;
}

/** Diagnose a quote with no anchorable match. */
export function diagnoseMissing(doc: Doc, quote: string): UnsupportedReason | null {
  for (const o of doc.flat.opaque) {
    if (normalizeText(o.text).includes(quote)) {
      return o.kind === 'code' ? 'INSIDE_CODE' : o.kind === 'macro' ? 'INSIDE_MACRO' : 'CONTAINS_INLINE_OBJECT';
    }
  }
  const loose = (s: string) => s.replace(/\n/g, ' ').replace(/ {2,}/g, ' ');
  const joined = loose(doc.norm.map((n) => n.text).join(' '));
  if (joined.includes(loose(quote))) return 'CROSSES_BLOCK';
  return null;
}

export function locate(doc: Doc, a: AnchorInput, version: number): LocateResult {
  let markerLost = false;

  // Path A: the suggestion's own inline-comment marker.
  if (a.markerRef) {
    const markerId = doc.flat.markers.get(a.markerRef);
    if (markerId === undefined) {
      markerLost = true;
    } else {
      const inside = markerContent(doc, markerId);
      if (inside) {
        const current = normalizeText(doc.flat.blocks[inside.block]!.text.slice(inside.dStart, inside.dEnd));
        if (current !== a.quote) return { verdict: 'CONFLICT', conflict: 'TEXT_CHANGED', currentText: current };
        const occ = findOccurrences(doc, a.quote).find(
          (o) => o.block === inside.block && o.dStart >= inside.dStart && o.dEnd <= inside.dEnd,
        );
        if (occ) return finish(doc, occ, [], markerId);
      } else {
        return { verdict: 'CONFLICT', conflict: 'TEXT_CHANGED', currentText: '' };
      }
    }
  }

  // Path B: quote + context.
  const occ = findOccurrences(doc, a.quote);
  if (occ.length === 0) {
    const reason = diagnoseMissing(doc, a.quote);
    if (reason) return { verdict: 'UNSUPPORTED', reason };
    return { verdict: 'CONFLICT', conflict: 'NOT_FOUND' };
  }

  const refVersion = a.anchoredVersion ?? a.baseVersion;
  if (version === refVersion) {
    if (occ.length !== a.occurrenceCount) return { verdict: 'CONFLICT', conflict: 'COUNT_CHANGED' };
    const target = occ[a.occurrenceIndex];
    if (!target || target.prefix !== a.prefix || target.suffix !== a.suffix) {
      return { verdict: 'CONFLICT', conflict: 'CONTEXT_CHANGED' };
    }
    return finish(doc, target, []);
  }

  const exact = occ.filter((o) => o.prefix === a.prefix && o.suffix === a.suffix);
  if (exact.length === 1) return finish(doc, exact[0]!, []);
  if (exact.length > 1) return { verdict: 'AMBIGUOUS', count: exact.length };

  const only = occ[0]!;
  const neighbourKept = (a.prefix !== '' && only.prefix === a.prefix) || (a.suffix !== '' && only.suffix === a.suffix);
  if (occ.length === 1 && a.occurrenceCount === 1 && !markerLost && neighbourKept) {
    return finish(doc, only, ['CONTEXT_CHANGED']);
  }
  return occ.length > 1 ? { verdict: 'AMBIGUOUS', count: occ.length } : { verdict: 'CONFLICT', conflict: 'CONTEXT_CHANGED' };
}

function finish(doc: Doc, occ: Occurrence, warnings: string[], ownMarker?: number): LocateResult {
  const reason = checkTarget(doc, occ, ownMarker, true);
  if (reason) return { verdict: 'UNSUPPORTED', reason };
  return { verdict: 'APPLY', occ, warnings, ownMarker };
}

function markerContent(doc: Doc, markerId: number): { block: number; dStart: number; dEnd: number } | null {
  for (const block of doc.flat.blocks) {
    let start = -1;
    let end = -1;
    for (let k = 0; k < block.text.length; k++) {
      if (block.boundaries[k]!.some((b) => b.id === markerId)) {
        if (start === -1) start = k;
        end = k + 1;
      }
    }
    if (start !== -1) return { block: block.index, dStart: start, dEnd: end };
  }
  return null;
}
