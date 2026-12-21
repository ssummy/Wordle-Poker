import type { Result } from './types';

export type GuessError = { code: 'too_short' | 'not_in_word_list'; message: string };

/**
 * Validate a guess against the dictionary. Req 2.3, 2.4, 5.6.
 * Accepts iff the word is five letters and in the dictionary.
 * Fewer than five characters gives "too short"; any other non-member gives "not in word list".
 */
export function validateGuess(
  word: string,
  dictionary: readonly string[] | ReadonlySet<string>,
): Result<string, GuessError> {
  if (word.length < 5) {
    return { ok: false, error: { code: 'too_short', message: 'too short' } };
  }
  const has = Array.isArray(dictionary)
    ? (dictionary as readonly string[]).includes(word)
    : (dictionary as ReadonlySet<string>).has(word);
  if (word.length !== 5 || !has) {
    return { ok: false, error: { code: 'not_in_word_list', message: 'not in word list' } };
  }
  return { ok: true, value: word };
}
