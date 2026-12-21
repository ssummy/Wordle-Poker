import type { Constraints } from './types';
import { feedback } from './feedback';

/**
 * Returns the dictionary words that satisfy every constraint.
 * Req 6.4, 7.3, 7.4, 17.1, 17.2, 17.3. The result is an intersection of independent
 * predicates, so it is order independent and idempotent, and the true secret is retained
 * whenever the recorded patterns came from feedback(guess, secret).
 */
export function candidates(dictionary: string[], c: Constraints): string[] {
  return dictionary.filter((w) => isCandidate(w, c));
}

function isCandidate(w: string, c: Constraints): boolean {
  for (const g of c.guesses) {
    const p = feedback(g.word, w);
    for (let i = 0; i < 5; i++) if (p[i] !== g.pattern[i]) return false;
  }
  for (const letter of c.eliminated) {
    if (w.includes(letter)) return false;
  }
  for (let i = 0; i < 5; i++) {
    const k = c.known[i];
    if (k && w[i] !== k) return false;
  }
  for (const { letter, position } of c.presentNotAt) {
    if (!w.includes(letter) || w[position] === letter) return false;
  }
  return true;
}
