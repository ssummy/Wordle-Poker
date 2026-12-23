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

/**
 * Masks a whole board. Face-up letters show at every position. A flipped tile of the First_Guess shows
 * its own letter only, so another copy of that letter in the word stays hidden.
 */
export function maskBoard(
  guesses: readonly { word: string; pattern: Pattern }[],
  revealed: Set<string>,
  flippedTiles: readonly number[] = [],
): MaskedTile[][] {
  return guesses.map((g, row) => {
    const tiles = maskGuess(g.word, g.pattern, revealed);
    if (row !== 0) return tiles;
    return tiles.map((t, i) => {
      const letter = g.word[i]?.toLowerCase() ?? '';
      return t.letter === null && letter !== '' && flippedTiles.includes(i) ? { ...t, letter, partial: true } : t;
    });
  });
}