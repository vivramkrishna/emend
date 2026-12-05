// Entity decoding with a per-unit source map (plan §G.2).
// Every UTF-16 unit of decoded text maps to the source span [srcStart, srcEnd) that produced it.

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  sbquo: '‚',
  bdquo: '„',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
  middot: '·',
  bull: '•',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  laquo: '«',
  raquo: '»',
  rarr: '→',
  larr: '←',
  harr: '↔',
  uarr: '↑',
  darr: '↓',
  le: '≤',
  ge: '≥',
  ne: '≠',
  thinsp: ' ',
  ensp: ' ',
  emsp: ' ',
  zwj: '\u200d',
  zwnj: '\u200c',
  shy: '­',
  iexcl: '¡',
  iquest: '¿',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  eacute: 'é',
  egrave: 'è',
  aacute: 'á',
  agrave: 'à',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  szlig: 'ß',
  ccedil: 'ç',
  ntilde: 'ñ',
};

export interface Decoded {
  text: string;
  srcStart: number[];
  srcEnd: number[];
}

/** Decode src[start, end) (a text token). Unknown or malformed entities stay literal with an identity map. */
export function decodeText(src: string, start: number, end: number, out: Decoded = { text: '', srcStart: [], srcEnd: [] }): Decoded {
  let text = out.text;
  let i = start;
  while (i < end) {
    const c = src[i]!;
    if (c === '&') {
      const semi = src.indexOf(';', i + 1);
      if (semi !== -1 && semi < end && semi - i <= 12) {
        const body = src.slice(i + 1, semi);
        let decoded: string | undefined;
        if (body.startsWith('#x') || body.startsWith('#X')) {
          const hex = body.slice(2);
          if (/^[0-9a-fA-F]{1,6}$/.test(hex)) decoded = safeCodePoint(parseInt(hex, 16));
        } else if (body.startsWith('#')) {
          const dec = body.slice(1);
          if (/^[0-9]{1,7}$/.test(dec)) decoded = safeCodePoint(parseInt(dec, 10));
        } else if (Object.prototype.hasOwnProperty.call(NAMED, body)) {
          decoded = NAMED[body];
        }
        if (decoded !== undefined) {
          for (let k = 0; k < decoded.length; k++) {
            out.srcStart.push(i);
            out.srcEnd.push(semi + 1);
          }
          text += decoded;
          i = semi + 1;
          continue;
        }
      }
    }
    text += c;
    out.srcStart.push(i);
    out.srcEnd.push(i + 1);
    i++;
  }
  out.text = text;
  return out;
}

function safeCodePoint(cp: number): string | undefined {
  if (!Number.isFinite(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return undefined;
  return String.fromCodePoint(cp);
}

/** Escape plain text for an XML text node. */
export function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Escape plain text for an XML attribute value or text node. */
export function escapeAttr(text: string): string {
  return escapeText(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
