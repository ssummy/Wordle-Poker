import type { MaskedTile, Pattern } from './types';

/**
 * Masks a guess for non-active viewers (Req 12.1-12.5).
 * Colors are always shown. A letter is shown iff it is in `revealed`,
 * at every position holding that letter.
 */
export function maskGuess(word: string, pattern: Pattern, revealed: Set<string>): MaskedTile[] {
  return pattern.map((color, i) => {
    const letter = word[i]?.toLowerCase() ?? '';
    return { color, letter: letter !== '' && revealed.has(letter) ? letter : null };
  });
}
