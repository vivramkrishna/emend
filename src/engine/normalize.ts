// Normalization for matching (plan §G.3), with a map from normalized units back to decoded block units.
// 1. NFC per grapheme cluster. 2. NBSP/figure/narrow NBSP and whitespace → U+0020 (except '\n', which marks a <br/>).
// 3. Collapse runs of spaces. 4. Drop U+200B, U+2060, U+FEFF. No case, quote or dash folding.

export interface Normalized {
  text: string;
  /** Decoded-unit range [start, end) behind each normalized unit. */
  from: number[];
  to: number[];
  /** True where a grapheme cluster starts in the normalized text. */
  clusterStart: boolean[];
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const DROP = /[\u200b\u2060\ufeff]/g;
const SPACE = /^[\s\u00a0\u2007\u202f]+$/;

export function normalizeWithMap(input: string): Normalized {
  const out: Normalized = { text: '', from: [], to: [], clusterStart: [] };
  let text = '';
  for (const { segment, index } of segmenter.segment(input)) {
    const end = index + segment.length;
    let cluster = segment;
    if (cluster.includes('\n')) {
      // A <br/> never merges with neighbours; keep it as its own unit.
      cluster = '\n';
    } else {
      cluster = cluster.replace(DROP, '');
      if (cluster === '') continue;
      if (SPACE.test(cluster)) cluster = ' ';
    }
    if (cluster === ' ' && text.endsWith(' ')) {
      // Collapse: the previous space now also covers this source range.
      out.to[out.to.length - 1] = end;
      continue;
    }
    const nfc = cluster.normalize('NFC');
    for (let k = 0; k < nfc.length; k++) {
      out.from.push(index);
      out.to.push(end);
      out.clusterStart.push(k === 0);
    }
    text += nfc;
  }
  out.text = text;
  return out;
}

/** Normalize a quote or replacement for comparison: same rules, then trim. */
export function normalizeText(input: string): string {
  return normalizeWithMap(input).text.trim();
}

/** Split into grapheme clusters. */
export function graphemes(input: string): string[] {
  return Array.from(segmenter.segment(input), (s) => s.segment);
}
