import { describe, expect, it } from 'vitest';
import { maskBoard } from './mask';
import { feedback } from './feedback';

describe('maskBoard with a flipped tile', () => {
  const guess = (word: string, secret: string) => ({ word, pattern: feedback(word, secret) });

  it('shows only the flipped copy of a repeated letter', () => {
    const [row] = maskBoard([guess('geese', 'where')], new Set(), [1]);
    expect(row.map((t) => t.letter)).toEqual([null, 'e', null, null, null]);
    expect(row[1].partial).toBe(true);
  });

  it('shows every copy when the letter is face up, and does not mark it partial', () => {
    const [row] = maskBoard([guess('geese', 'where')], new Set(['e']), [1]);
    expect(row.map((t) => t.letter)).toEqual([null, 'e', 'e', null, 'e']);
    expect(row[1].partial).toBeUndefined();
  });

  it('only flips tiles of the First_Guess', () => {
    const rows = maskBoard([guess('crane', 'where'), guess('geese', 'where')], new Set(), [1]);
    expect(rows[0][1].letter).toBe('r');
    expect(rows[1].every((t) => t.letter === null)).toBe(true);
  });
});