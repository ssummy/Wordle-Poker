/** Revealed_Letters for every Player in Round 1 only (Req 13.1). */
export const DEFAULT_REVEALED: readonly string[] = ['r', 'l', 's', 't', 'n', 'e'];

/**
 * Computes a Player's Revealed_Letters for a later Round from their own previous First_Guess only.
 * The default letters never apply after Round 1.
 * - null (no First_Guess last Round): nothing is revealed.
 * - otherwise: the distinct letters of that guess. A Flip_Reveal is granted when it contains E.
 */
export function nextRevealed(prevFirstGuess: string | null): { revealed: Set<string>; flipGranted: boolean } {
  if (prevFirstGuess === null) return { revealed: new Set(), flipGranted: false };
  const revealed = new Set(prevFirstGuess.toLowerCase().split(''));
  return { revealed, flipGranted: revealed.has('e') };
}