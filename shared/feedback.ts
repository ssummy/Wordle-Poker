import type { Color, Pattern } from './types';

/** Standard two-pass Wordle feedback. Req 2.2, 17.4. Inputs are 5-letter lowercase words. */
export function feedback(guess: string, secret: string): Pattern {
  const result: Color[] = ['grey', 'grey', 'grey', 'grey', 'grey'];
  const remaining = new Map<string, number>();

  // Pass 1: greens, and count the secret letters not matched by a green.
  for (let i = 0; i < 5; i++) {
    if (guess[i] === secret[i]) {
      result[i] = 'green';
    } else {
      remaining.set(secret[i], (remaining.get(secret[i]) ?? 0) + 1);
    }
  }

  // Pass 2: yellows while unmatched secret letters remain.
  for (let i = 0; i < 5; i++) {
    if (result[i] === 'green') continue;
    const n = remaining.get(guess[i]) ?? 0;
    if (n > 0) {
      result[i] = 'yellow';
      remaining.set(guess[i], n - 1);
    }
  }

  return result as Pattern;
}
