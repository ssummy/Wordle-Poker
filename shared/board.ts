import { feedback } from './feedback';
import { validateGuess } from './validate';
import type { BoardState, Pattern, Result } from './types';

export const MAX_GUESSES = 6;

export interface Board {
  secret: string;
  guesses: { word: string; pattern: Pattern }[];
  state: BoardState;
}

export type BoardError = { code: string; message: string };

/** Random number source returning a float in [0, 1). */
export type Rng = () => number;

/** Pick a Secret_Word uniformly from the dictionary. Req 1.5. */
export function pickSecret(dictionary: readonly string[], rng: Rng = Math.random): string {
  if (dictionary.length === 0) throw new Error('dictionary is empty');
  const i = Math.min(dictionary.length - 1, Math.floor(rng() * dictionary.length));
  return dictionary[i];
}

export function newBoard(secret: string): Board {
  return { secret, guesses: [], state: 'playing' };
}

/** Guess count so far. Req 2.5. */
export function guessCount(board: Board): number {
  return board.guesses.length;
}

/**
 * Add a guess. Pure: returns a new Board and never mutates the input.
 * Rejects invalid guesses and any guess once the board is won or lost.
 * Req 2.5, 2.6, 11.4.
 */
export function addGuess(
  board: Board,
  word: string,
  dictionary: readonly string[] | ReadonlySet<string>,
): Result<Board, BoardError> {
  if (board.state !== 'playing') {
    return { ok: false, error: { code: 'board_complete', message: 'board is already complete' } };
  }
  const valid = validateGuess(word, dictionary);
  if (!valid.ok) return valid;

  const pattern = feedback(word, board.secret);
  const guesses = [...board.guesses, { word, pattern }];
  let state: BoardState = 'playing';
  if (word === board.secret) state = 'won';
  else if (guesses.length >= MAX_GUESSES) state = 'lost';
  return { ok: true, value: { secret: board.secret, guesses, state } };
}
