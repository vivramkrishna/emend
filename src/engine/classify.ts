// Element classes (plan §G.2). Anything not listed is opaque.

export type ElementClass =
  | 'block'
  | 'container'
  | 'mark'
  | 'boundary'
  | 'break'
  | 'macro'
  | 'code-body'
  | 'parameter'
  | 'rich-body'
  | 'object'
  | 'unknown';

const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'td', 'th', 'blockquote', 'pre', 'ac:task-body', 'ac:caption']);
const CONTAINER = new Set([
  'ul',
  'ol',
  'table',
  'tbody',
  'thead',
  'tfoot',
  'tr',
  'colgroup',
  'ac:task-list',
  'ac:task',
  'ac:layout',
  'ac:layout-section',
  'ac:layout-cell',
]);
const MARK = new Set(['strong', 'b', 'em', 'i', 'u', 's', 'del', 'span', 'sub', 'sup', 'code', 'small']);
const BOUNDARY = new Set(['a', 'ac:inline-comment-marker']);
const OBJECT = new Set(['ac:link', 'ac:emoticon', 'ac:image', 'time', 'ac:placeholder']);

/** Macros whose rich-text body is ordinary page text that may be edited. */
export const TEXT_MACROS = new Set(['info', 'note', 'tip', 'warning', 'panel', 'expand']);
/** Macros whose content is code: quotes found only there are INSIDE_CODE. */
export const CODE_MACROS = new Set(['code', 'noformat']);

export function classify(name: string): ElementClass {
  if (BLOCK.has(name)) return 'block';
  if (CONTAINER.has(name)) return 'container';
  if (MARK.has(name)) return 'mark';
  if (BOUNDARY.has(name)) return 'boundary';
  if (name === 'br') return 'break';
  if (name === 'ac:structured-macro') return 'macro';
  if (name === 'ac:plain-text-body') return 'code-body';
  if (name === 'ac:parameter') return 'parameter';
  if (name === 'ac:rich-text-body') return 'rich-body';
  if (OBJECT.has(name) || name.startsWith('ri:') || name.startsWith('ac:adf-')) return 'object';
  return 'unknown';
}
