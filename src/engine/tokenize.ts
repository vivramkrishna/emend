// Single-pass tokenizer for Confluence storage format (XHTML-like). Plan §G.2.
// Offsets are UTF-16 code-unit indices into the source. Concatenating every token's source span gives the input back.
// Any unbalanced or unparsable markup throws TokenizeError: the engine refuses rather than guessing.

export type TokenKind = 'open' | 'close' | 'selfclose' | 'text' | 'cdata' | 'comment' | 'pi';

export interface Token {
  kind: TokenKind;
  /** Lower-cased element name for open/close/selfclose. */
  name?: string;
  start: number;
  end: number;
  /** For open/selfclose: index of the matching close token (open) or itself (selfclose). */
  match?: number;
}

export class TokenizeError extends Error {
  constructor(
    message: string,
    readonly offset: number,
  ) {
    super(message);
    this.name = 'TokenizeError';
  }
}

/** Elements that are void in HTML; tolerated without a self-closing slash. */
const VOID = new Set(['br', 'hr', 'img', 'col', 'wbr', 'input', 'meta', 'link', 'area', 'base', 'source']);

const NAME_START = /[A-Za-z_:]/;
const NAME_CHAR = /[-A-Za-z0-9_:.]/;

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  const stack: number[] = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt === -1) {
      tokens.push({ kind: 'text', start: i, end: n });
      break;
    }
    if (lt > i) tokens.push({ kind: 'text', start: i, end: lt });
    i = lt;

    if (src.startsWith('<!--', i)) {
      const close = src.indexOf('-->', i + 4);
      if (close === -1) throw new TokenizeError('unterminated comment', i);
      tokens.push({ kind: 'comment', start: i, end: close + 3 });
      i = close + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const close = src.indexOf(']]>', i + 9);
      if (close === -1) throw new TokenizeError('unterminated CDATA', i);
      tokens.push({ kind: 'cdata', start: i, end: close + 3 });
      i = close + 3;
      continue;
    }
    if (src.startsWith('<?', i)) {
      const close = src.indexOf('?>', i + 2);
      if (close === -1) throw new TokenizeError('unterminated processing instruction', i);
      tokens.push({ kind: 'pi', start: i, end: close + 2 });
      i = close + 2;
      continue;
    }
    if (src.startsWith('<!', i)) {
      const close = src.indexOf('>', i + 2);
      if (close === -1) throw new TokenizeError('unterminated declaration', i);
      tokens.push({ kind: 'pi', start: i, end: close + 1 });
      i = close + 1;
      continue;
    }

    const isClose = src[i + 1] === '/';
    let j = i + (isClose ? 2 : 1);
    if (j >= n || !NAME_START.test(src[j]!)) throw new TokenizeError('invalid tag start', i);
    const nameStart = j;
    while (j < n && NAME_CHAR.test(src[j]!)) j++;
    const name = src.slice(nameStart, j).toLowerCase();

    // Scan to the end of the tag, skipping quoted attribute values (they may contain '>' or '/').
    let quote: string | null = null;
    for (; j < n; j++) {
      const c = src[j]!;
      if (quote) {
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '>') {
        break;
      } else if (c === '<') {
        throw new TokenizeError('unexpected < inside tag', j);
      }
    }
    if (j >= n) throw new TokenizeError('unterminated tag', i);
    const end = j + 1;

    if (isClose) {
      if (src.slice(nameStart + name.length, j).trim() !== '') throw new TokenizeError('attributes on close tag', i);
      const openIdx = stack.pop();
      if (openIdx === undefined || tokens[openIdx]!.name !== name) throw new TokenizeError(`unbalanced </${name}>`, i);
      tokens.push({ kind: 'close', name, start: i, end, match: openIdx });
      tokens[openIdx]!.match = tokens.length - 1;
    } else {
      const selfClosing = src[j - 1] === '/' || VOID.has(name);
      const idx = tokens.length;
      tokens.push({ kind: selfClosing ? 'selfclose' : 'open', name, start: i, end, match: selfClosing ? idx : undefined });
      if (!selfClosing) stack.push(idx);
    }
    i = end;
  }

  if (stack.length > 0) throw new TokenizeError(`unclosed <${tokens[stack[stack.length - 1]!]!.name}>`, tokens[stack[0]!]!.start);
  return tokens;
}

/** Attributes of an open/selfclose tag, values entity-decoded. Names keep their original case. */
export function attributes(src: string, token: Token): Record<string, string> {
  const attrs: Record<string, string> = {};
  const raw = src.slice(token.start, token.end);
  const re = /([^\s=/<>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  // Skip the tag name itself.
  const firstSpace = raw.search(/\s/);
  if (firstSpace === -1) return attrs;
  re.lastIndex = firstSpace;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]!] = decodeAttr(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function decodeAttr(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (all, body: string) => {
    if (body === 'amp') return '&';
    if (body === 'lt') return '<';
    if (body === 'gt') return '>';
    if (body === 'quot') return '"';
    if (body === 'apos') return "'";
    const cp = body.startsWith('#x') ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return Number.isFinite(cp) && cp <= 0x10ffff ? String.fromCodePoint(cp) : all;
  });
}
