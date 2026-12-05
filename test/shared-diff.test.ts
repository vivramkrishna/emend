import { describe, expect, it } from 'vitest';
import { ago, clipEnd, clipStart, wordDiff } from '../src/shared/diff';

describe('wordDiff (display only)', () => {
  it('finds the changed words with the shared context', () => {
    expect(wordDiff('the refund window is 14 days unless', 'the refund window is 30 days unless')).toEqual({ before: 'the refund window is ', removed: '14', inserted: '30', after: ' days unless' });
    expect(wordDiff('Retries happen three times', 'Retries happen five times')).toMatchObject({ removed: 'three', inserted: 'five' });
  });
  it('handles insertions, deletions, identical and empty strings', () => {
    expect(wordDiff('a c', 'a b c')).toEqual({ before: 'a ', removed: '', inserted: 'b ', after: 'c' });
    expect(wordDiff('a b c', 'a c')).toEqual({ before: 'a ', removed: 'b ', inserted: '', after: 'c' });
    expect(wordDiff('same', 'same')).toEqual({ before: 'same', removed: '', inserted: '', after: '' });
    expect(wordDiff('', 'new')).toEqual({ before: '', removed: '', inserted: 'new', after: '' });
  });
  it('never splits a word', () => {
    expect(wordDiff('seconds', 'second')).toEqual({ before: '', removed: 'seconds', inserted: 'second', after: '' });
  });
});

describe('clip and ago', () => {
  it('clips at word boundaries', () => {
    expect(clipStart('alpha beta gamma delta', 11)).toBe('…gamma delta');
    expect(clipEnd('alpha beta gamma delta', 11)).toBe('alpha beta…');
    expect(clipStart('short', 10)).toBe('short');
  });
  it('formats relative times', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    expect(ago('2026-12-04T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-12-04T11:50:00Z', now)).toBe('10 min ago');
    expect(ago('2026-12-04T09:00:00Z', now)).toBe('3 h ago');
    expect(ago('2026-12-02T12:00:00Z', now)).toBe('2 d ago');
    expect(ago('2026-11-01T12:00:00Z', now)).toBe('2026-11-01');
    expect(ago(undefined, now)).toBe('');
  });
});
