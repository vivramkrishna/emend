// Batch planning (plan §G.1, §G.6). Pure: strings in, plain objects out.

import type { ConflictReason, UnsupportedReason, Verdict } from '../shared/types';
import { utf8Length } from '../shared/hash';
import { storageHash } from './canonical';
import { TokenizeError } from './tokenize';
import { analyze, editCrossesMarker, locate, type AnchorInput, type Doc, type Occurrence } from './locate';
import { planEdit, splice, type Edit, type EditPlan } from './splice';
import { verifyUnrelatedPreserved } from './invariants';

export const MAX_PAGE_BYTES = 1024 * 1024;
const WORD_CHAR = /[\p{L}\p{N}_]/u;
const DISPLAY_CONTEXT = 60;

export interface PlanInput {
  id: string;
  anchor: AnchorInput;
  replacement: string;
}

export interface PlanItem {
  suggestionId: string;
  verdict: Extract<Verdict, 'APPLY' | 'CONFLICT' | 'AMBIGUOUS' | 'UNSUPPORTED'>;
  reason?: UnsupportedReason;
  conflict?: ConflictReason;
  /** AMBIGUOUS: how many places now match. */
  count?: number;
  /** CONFLICT(TEXT_CHANGED): the text now inside the suggestion's highlight. */
  currentText?: string;
  /** APPLY: the whole block before and after (decoded text), plus the changed core and some context. */
  before?: string;
  after?: string;
  removed?: string;
  inserted?: string;
  contextBefore?: string;
  contextAfter?: string;
  formattingWarning?: string;
  warnings: string[];
  /** Source range of the matched quote (for overlap detection and audit). */
  range?: [number, number];
}

export interface PlanResult {
  pageVersion: number;
  items: PlanItem[];
  /** Present only when at least one item is APPLY. */
  newBody?: string;
  newBodySha256?: string;
}

export function plan(src: string, version: number, inputs: readonly PlanInput[]): PlanResult {
  const refuseAll = (reason: UnsupportedReason): PlanResult => ({
    pageVersion: version,
    items: inputs.map((s) => ({ suggestionId: s.id, verdict: 'UNSUPPORTED', reason, warnings: [] })),
  });
  if (utf8Length(src) > MAX_PAGE_BYTES) return refuseAll('PAGE_TOO_LARGE');

  let doc: Doc;
  try {
    doc = analyze(src);
  } catch (err) {
    if (err instanceof TokenizeError) return refuseAll('MALFORMED_STORAGE');
    throw err;
  }

  const located: { input: PlanInput; item: PlanItem; occ?: Occurrence; edit?: EditPlan }[] = inputs.map((input) => {
    const loc = locate(doc, input.anchor, version);
    switch (loc.verdict) {
      case 'APPLY': {
        const edit = planEdit(doc, loc.occ, input.replacement);
        // The quote may span other highlights; the change itself must not straddle a highlight edge.
        if (editCrossesMarker(doc, loc.occ.block, edit.dStart, edit.dEnd, loc.ownMarker)) {
          return { input, item: { suggestionId: input.id, verdict: 'UNSUPPORTED', reason: 'CROSSES_COMMENT_MARKER', warnings: [] } };
        }
        return {
          input,
          occ: loc.occ,
          edit,
          item: {
            suggestionId: input.id,
            verdict: 'APPLY',
            warnings: [...loc.warnings, ...(edit.formattingWarning ? ['FORMATTING_LOST'] : [])],
            formattingWarning: edit.formattingWarning,
            range: [loc.occ.srcStart, loc.occ.srcEnd],
          },
        };
      }
      case 'CONFLICT':
        return { input, item: { suggestionId: input.id, verdict: 'CONFLICT', conflict: loc.conflict, currentText: loc.currentText, warnings: [] } };
      case 'AMBIGUOUS':
        return { input, item: { suggestionId: input.id, verdict: 'AMBIGUOUS', count: loc.count, warnings: [] } };
      case 'UNSUPPORTED':
        return { input, item: { suggestionId: input.id, verdict: 'UNSUPPORTED', reason: loc.reason, warnings: [] } };
    }
  });

  // Overlapping (or touching, within one block) targets: both become CONFLICT(OVERLAP).
  const applying = located.filter((l) => l.item.verdict === 'APPLY');
  const overlapped = new Set<number>();
  for (let i = 0; i < applying.length; i++) {
    for (let j = i + 1; j < applying.length; j++) {
      const a = applying[i]!.occ!;
      const b = applying[j]!.occ!;
      const intersects = a.srcStart < b.srcEnd && b.srcStart < a.srcEnd;
      const touches = a.block === b.block && (a.srcEnd === b.srcStart || b.srcEnd === a.srcStart);
      if (intersects || touches) {
        overlapped.add(i);
        overlapped.add(j);
      }
    }
  }
  overlapped.forEach((i) => {
    const l = applying[i]!;
    l.item = { suggestionId: l.input.id, verdict: 'CONFLICT', conflict: 'OVERLAP', warnings: [] };
    l.occ = undefined;
    l.edit = undefined;
  });

  const winners = located.filter((l) => l.item.verdict === 'APPLY');
  if (winners.length === 0) return { pageVersion: version, items: located.map((l) => l.item) };

  const edits: Edit[] = winners.flatMap((l) => l.edit!.edits);
  const newBody = splice(src, edits);
  verifyUnrelatedPreserved(src, newBody, edits);

  // Display text per block, with every change in that block applied (decoded units, descending).
  const afterByBlock = new Map<number, string>();
  for (const l of [...winners].sort((x, y) => y.edit!.dStart - x.edit!.dStart)) {
    const blockIdx = l.occ!.block;
    const text = afterByBlock.get(blockIdx) ?? doc.flat.blocks[blockIdx]!.text;
    afterByBlock.set(blockIdx, text.slice(0, l.edit!.dStart) + l.edit!.inserted + text.slice(l.edit!.dEnd));
  }
  for (const l of winners) {
    const text = doc.flat.blocks[l.occ!.block]!.text;
    const after = afterByBlock.get(l.occ!.block)!;
    l.item.before = text;
    l.item.after = after;
    // Display only: widen the minimal character edit to whole words ("three → five", not "thre → fiv").
    // The write itself still changes only the minimal span.
    const { dStart, dEnd } = l.edit!;
    let ws = dStart;
    while (ws > 0 && WORD_CHAR.test(text[ws - 1]!)) ws--;
    let we = dEnd;
    while (we < text.length && WORD_CHAR.test(text[we]!)) we++;
    l.item.removed = text.slice(ws, we);
    l.item.inserted = text.slice(ws, dStart) + l.edit!.inserted + text.slice(dEnd, we);
    l.item.contextBefore = text.slice(Math.max(0, ws - DISPLAY_CONTEXT), ws);
    l.item.contextAfter = text.slice(we, we + DISPLAY_CONTEXT);
    if (after.trim() === '') l.item.warnings.push('EMPTIES_BLOCK');
  }

  return { pageVersion: version, items: located.map((l) => l.item), newBody, newBodySha256: storageHash(newBody) };
}
