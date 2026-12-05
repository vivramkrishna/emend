// Canonical form of a storage body for "is this the body we planned?" checks (S1, observed live 4 Dec 2026):
// Confluence re-serializes macro start tags on save (attribute order changed), so the stored bytes
// differ from the bytes Redline sent even when nothing else changed. The canonical form keeps every
// text, CDATA and comment byte, the element structure and every attribute name and value, and drops
// only attribute order, attribute quoting and whitespace inside tags.
import { sha256Hex } from '../shared/hash';
import { escapeAttr } from './entities';
import { attributes, tokenize } from './tokenize';

export function canonicalStorage(src: string): string {
  const out: string[] = [];
  for (const t of tokenize(src)) {
    if (t.kind === 'open' || t.kind === 'selfclose') {
      const attrs = attributes(src, t);
      const parts = Object.keys(attrs)
        .sort()
        .map((k) => ` ${k}="${escapeAttr(attrs[k]!)}"`)
        .join('');
      out.push(`<${t.name}${parts}${t.kind === 'selfclose' ? '/' : ''}>`);
    } else if (t.kind === 'close') {
      out.push(`</${t.name}>`);
    } else {
      out.push(src.slice(t.start, t.end));
    }
  }
  return out.join('');
}

/** Hash used to bind previews, attempts and post-write checks to a planned body. */
export function storageHash(src: string): string {
  return sha256Hex(canonicalStorage(src));
}
