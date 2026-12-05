// Display helpers for the UI (pure, no Forge imports). Never used on the write path.

export interface WordDiff {
  before: string;
  removed: string;
  inserted: string;
  after: string;
}

const TOKEN = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;

/** The smallest whole-word change from `a` to `b`, with the shared text around it (for "…14 days → 30 days…"). */
export function wordDiff(a: string, b: string): WordDiff {
  const x = a.match(TOKEN) ?? [];
  const y = b.match(TOKEN) ?? [];
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let j = 0;
  while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
  return {
    before: x.slice(0, i).join(''),
    removed: x.slice(i, x.length - j).join(''),
    inserted: y.slice(i, y.length - j).join(''),
    after: x.slice(x.length - j).join(''),
  };
}

/** Keep at most `n` characters next to the change, cutting at a word boundary and marking the cut with "…". */
export function clipStart(s: string, n: number): string {
  if (s.length <= n) return s;
  const cut = s.slice(s.length - n);
  if (/\s/.test(s[s.length - n - 1]!)) return '…' + cut.trimStart();
  const sp = cut.indexOf(' ');
  return '…' + (sp >= 0 && sp < n / 2 ? cut.slice(sp + 1) : cut);
}

export function clipEnd(s: string, n: number): string {
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  if (/\s/.test(s[n]!)) return cut.trimEnd() + '…';
  const sp = cut.lastIndexOf(' ');
  return (sp > n / 2 ? cut.slice(0, sp) : cut) + '…';
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", else a date. */
export function ago(iso: string | undefined, now: number): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toISOString().slice(0, 10);
}
