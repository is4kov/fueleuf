import { describe, expect, it } from 'vitest';

import { lineDiff } from './ariaDiff.js';

const lines = (...items) => `${items.join('\n')}\n`;

describe('lineDiff', () => {
  it('is empty when nothing changed', () => {
    expect(lineDiff(lines('a', 'b'), lines('a', 'b'))).toBe('');
  });

  it('marks removed and added lines with context around them', () => {
    const before = lines('a', 'b', 'c', 'd', 'e', 'f');
    const after = lines('a', 'b', 'c', 'x', 'e', 'f');
    expect(lineDiff(before, after)).toBe(['@@', ' b', ' c', '-d', '+x', ' e', ' f'].join('\n'));
  });

  it('separates changes far apart with @@', () => {
    const before = lines('a', '1', '2', '3', '4', '5', '6', 'b');
    const after = lines('x', '1', '2', '3', '4', '5', '6', 'y');
    expect(lineDiff(before, after, 1)).toBe(
      ['@@', '-a', '+x', ' 1', '@@', ' 6', '-b', '+y'].join('\n'),
    );
  });

  it('shows a whole new view as added lines', () => {
    expect(lineDiff('', lines('a'))).toBe(['@@', '+a'].join('\n'));
  });
});
