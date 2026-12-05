// Flatten storage into text blocks with a reversible map back to source offsets (plan §G.2).

import { attributes, tokenize, type Token } from './tokenize';
import { decodeText, type Decoded } from './entities';
import { classify, CODE_MACROS, TEXT_MACROS } from './classify';

export const OBJECT_CHAR = '\ufffc';
export const BREAK_CHAR = '\n';

export interface Boundary {
  /** Token index of the element's open tag. */
  id: number;
  kind: 'link' | 'marker';
  ref?: string;
}

export interface Block {
  index: number;
  /** Element name of the enclosing block, or '#implicit' for text outside any block element. */
  tag: string;
  /** Decoded visible text. '\n' for <br/>, U+FFFC for inline objects. */
  text: string;
  srcStart: number[];
  srcEnd: number[];
  /** Index of the text token that produced each unit; -1 for synthetic units (break, object). */
  tok: number[];
  boundaries: (readonly Boundary[])[];
  marks: (readonly number[])[];
}

export type OpaqueKind = 'code' | 'macro' | 'object';

export interface OpaqueText {
  kind: OpaqueKind;
  text: string;
}

export interface Flat {
  src: string;
  tokens: Token[];
  blocks: Block[];
  opaque: OpaqueText[];
  /** Inline-comment marker ref → open-tag token index. */
  markers: Map<string, number>;
}

interface Ctx {
  blockTag: string | null;
  boundaries: readonly Boundary[];
  marks: readonly number[];
}

const NO_BOUNDARIES: readonly Boundary[] = Object.freeze([]);
const NO_MARKS: readonly number[] = Object.freeze([]);

export function flatten(src: string): Flat {
  const tokens = tokenize(src);
  const blocks: Block[] = [];
  const opaque: OpaqueText[] = [];
  const markers = new Map<string, number>();
  let current: Block | null = null;

  const endSegment = () => {
    if (current && current.text.length > 0) {
      if (current.tag !== '#implicit' || current.text.trim() !== '') {
        current.index = blocks.length;
        blocks.push(current);
      }
    }
    current = null;
  };

  const segment = (ctx: Ctx): Block => {
    if (!current) {
      current = { index: -1, tag: ctx.blockTag ?? '#implicit', text: '', srcStart: [], srcEnd: [], tok: [], boundaries: [], marks: [] };
    }
    return current;
  };

  const appendSynthetic = (ctx: Ctx, ch: string, start: number, end: number) => {
    const b = segment(ctx);
    b.text += ch;
    b.srcStart.push(start);
    b.srcEnd.push(end);
    b.tok.push(-1);
    b.boundaries.push(ctx.boundaries);
    b.marks.push(ctx.marks);
  };

  const appendText = (ctx: Ctx, tokIdx: number, tok: Token) => {
    const decoded = decodeText(src, tok.start, tok.end);
    if (decoded.text.length === 0) return;
    const b = segment(ctx);
    b.text += decoded.text;
    for (let k = 0; k < decoded.text.length; k++) {
      b.srcStart.push(decoded.srcStart[k]!);
      b.srcEnd.push(decoded.srcEnd[k]!);
      b.tok.push(tokIdx);
      b.boundaries.push(ctx.boundaries);
      b.marks.push(ctx.marks);
    }
  };

  /** Collect the visible-ish text of an opaque subtree (text and CDATA), for INSIDE_* diagnosis. */
  const collectOpaque = (from: number, to: number, kind: OpaqueKind) => {
    const acc: Decoded = { text: '', srcStart: [], srcEnd: [] };
    for (let i = from; i < to; i++) {
      const t = tokens[i]!;
      if (t.kind === 'text') {
        decodeText(src, t.start, t.end, acc);
        acc.text += ' ';
        acc.srcStart.push(t.end);
        acc.srcEnd.push(t.end);
      } else if (t.kind === 'cdata') {
        acc.text += src.slice(t.start + 9, t.end - 3) + ' ';
      }
    }
    if (acc.text.trim() !== '') opaque.push({ kind, text: acc.text });
  };

  const walk = (from: number, to: number, ctx: Ctx) => {
    let i = from;
    while (i < to) {
      const t = tokens[i]!;
      if (t.kind === 'text') {
        appendText(ctx, i, t);
        i++;
        continue;
      }
      if (t.kind === 'cdata') {
        collectOpaque(i, i + 1, 'code');
        i++;
        continue;
      }
      if (t.kind === 'comment' || t.kind === 'pi' || t.kind === 'close') {
        i++;
        continue;
      }
      // open or selfclose
      const name = t.name!;
      const isOpen = t.kind === 'open';
      const childFrom = i + 1;
      const childTo = isOpen ? t.match! : i + 1;
      const elemEnd = isOpen ? tokens[t.match!]!.end : t.end;
      const next = isOpen ? t.match! + 1 : i + 1;

      switch (classify(name)) {
        case 'block':
          endSegment();
          walk(childFrom, childTo, { blockTag: name, boundaries: NO_BOUNDARIES, marks: NO_MARKS });
          endSegment();
          break;
        case 'container':
        case 'rich-body':
          endSegment();
          walk(childFrom, childTo, { blockTag: null, boundaries: NO_BOUNDARIES, marks: NO_MARKS });
          endSegment();
          break;
        case 'mark':
          walk(childFrom, childTo, { ...ctx, marks: [...ctx.marks, i] });
          break;
        case 'boundary': {
          const attrs = attributes(src, t);
          // Confluence splits a highlight into several elements with the same ac:ref when it overlaps another
          // highlight (seen live 4 Dec, D-34). All pieces of one ref share one boundary id, so they act as one marker.
          const ref = name === 'a' ? undefined : attrs['ac:ref'];
          const id = ref !== undefined ? (markers.get(ref) ?? i) : i;
          const boundary: Boundary = name === 'a' ? { id, kind: 'link' } : { id, kind: 'marker', ref };
          if (ref !== undefined && !markers.has(ref)) markers.set(ref, i);
          walk(childFrom, childTo, { ...ctx, boundaries: [...ctx.boundaries, boundary] });
          break;
        }
        case 'break':
          appendSynthetic(ctx, BREAK_CHAR, t.start, elemEnd);
          break;
        case 'macro': {
          const macroName = (attributes(src, t)['ac:name'] ?? '').toLowerCase();
          if (TEXT_MACROS.has(macroName)) {
            endSegment();
            // Only the rich-text body is page text; parameters are configuration.
            let k = childFrom;
            while (k < childTo) {
              const c = tokens[k]!;
              if (c.kind === 'open' && c.name === 'ac:rich-text-body') {
                walk(k + 1, c.match!, { blockTag: null, boundaries: NO_BOUNDARIES, marks: NO_MARKS });
                endSegment();
                k = c.match! + 1;
              } else if (c.kind === 'open') {
                k = c.match! + 1;
              } else {
                k++;
              }
            }
            endSegment();
          } else {
            collectOpaque(childFrom, childTo, CODE_MACROS.has(macroName) ? 'code' : 'macro');
            if (ctx.blockTag !== null) appendSynthetic(ctx, OBJECT_CHAR, t.start, elemEnd);
          }
          break;
        }
        case 'code-body':
          collectOpaque(childFrom, childTo, 'code');
          break;
        case 'parameter':
          break;
        case 'object':
          collectOpaque(childFrom, childTo, 'object');
          appendSynthetic(ctx, OBJECT_CHAR, t.start, elemEnd);
          break;
        case 'unknown':
          if (ctx.blockTag !== null) {
            collectOpaque(childFrom, childTo, 'object');
            appendSynthetic(ctx, OBJECT_CHAR, t.start, elemEnd);
          } else {
            endSegment();
            collectOpaque(childFrom, childTo, 'macro');
          }
          break;
      }
      i = next;
    }
  };

  walk(0, tokens.length, { blockTag: null, boundaries: NO_BOUNDARIES, marks: NO_MARKS });
  endSegment();
  return { src, tokens, blocks, opaque, markers };
}
