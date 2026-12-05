import { describe, expect, it } from 'vitest';
import { placeLabel } from '../src/shared/place';

describe('placeLabel', () => {
  it('shows in-block context and the kind of block', () => {
    expect(placeLabel({ index: 0, before: 'Returns: the ', match: 'refund window', after: ' is 14 days.', blockTag: 'p' }))
      .toBe('1. …Returns: the [refund window] is 14 days.…');
    expect(placeLabel({ index: 1, before: 'FAQ: the ', match: 'refund window', after: ' is 14 days.', blockTag: 'li' }))
      .toBe('2. List item: …FAQ: the [refund window] is 14 days.…');
  });

  it('adds no ellipsis where there is no context', () => {
    expect(placeLabel({ index: 0, before: '', match: 'Check.', after: '', blockTag: 'td' })).toBe('1. Table cell: [Check.]');
  });

  it('falls back to the neighbouring block when the block itself gives little context', () => {
    const a = placeLabel({ index: 0, before: '', match: 'Check.', after: '', blockTag: 'li', prevText: 'Steps for refunds:', nextText: 'Check.' });
    const b = placeLabel({ index: 1, before: '', match: 'Check.', after: '', blockTag: 'li', prevText: 'Check.', nextText: 'Then close.' });
    expect(a).toBe('1. List item: [Check.] — after “Steps for refunds:”');
    expect(b).toBe('2. List item: [Check.] — after “Check.”');
    expect(a).not.toBe(b);
    expect(placeLabel({ index: 0, before: '', match: 'X', after: '', nextText: 'Next one' })).toBe('1. [X] — before “Next one”');
  });

  it('keeps long context short and notes unusable places', () => {
    const label = placeLabel({ index: 2, before: 'a'.repeat(80), match: 'X', after: 'b'.repeat(80), prevText: 'never shown' }, 'it is inside a code block');
    expect(label.replace(' (can’t be used: it is inside a code block)', '').length).toBeLessThan(100);
    expect(label).not.toContain('never shown');
    expect(label.endsWith('(can’t be used: it is inside a code block)')).toBe(true);
  });
});
