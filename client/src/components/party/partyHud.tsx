import { useEffect, useRef, useState, memo } from 'react';
import {
  addBoardGuessToAll,
  addTree,
  syncFlipped,
  type BoardGuess,
  type Forest,
  type MaskedTile,
  type Pattern,
  type SourceRow,
} from '@wordle/shared';
import { PracticeHUD } from '../hud';

/**
 * Guesses usable as HUD constraints, taken from a masked board. A row is used only when every
 * letter is visible, so the HUD never depends on hidden letters (Req 9.5).
 */
export function visibleGuesses(board: readonly { tiles: readonly MaskedTile[] }[]): BoardGuess[] {
  const out: BoardGuess[] = [];
  for (const row of board) {
    if (row.tiles.some((t) => t.letter === null)) continue;
    out.push({
      word: row.tiles.map((t) => t.letter as string).join(''),
      pattern: row.tiles.map((t) => t.color) as Pattern,
    });
  }
  return out;
}

export interface PartyHudProps {
  dictionary: string[];
  allowed?: ReadonlySet<string>;
  /** The viewer's own masked board from the RoomView. */
  board: readonly { tiles: readonly MaskedTile[] }[];
  /** The other Players' boards, masked. Their visible letters become Flipped Letters rows. */
  others?: readonly { id: string; board: readonly { tiles: readonly MaskedTile[] }[] }[];
  /** Resets the Trees when the Round changes. */
  round: number;
}

/** Practice_HUD for Party_Mode, built from the masked view only (Req 9.2, 9.5). */
export const PartyHud = memo(function PartyHud({ dictionary, allowed, board, others = [], round }: PartyHudProps) {
  const guesses = visibleGuesses(board);
  const source: SourceRow[] = others.flatMap((p) => p.board.map((r, i) => ({ key: p.id + ':' + i, tiles: r.tiles })));
  const sourceKey = JSON.stringify(source);
  const [forest, setForest] = useState<Forest>(() => syncFlipped(dictionary, addTree(dictionary, [], guesses), source));
  const applied = useRef(guesses.length);
  const lastRound = useRef(round);

  useEffect(() => {
    if (lastRound.current !== round || guesses.length < applied.current) {
      lastRound.current = round;
      applied.current = guesses.length;
      setForest(syncFlipped(dictionary, addTree(dictionary, [], guesses), source));
      return;
    }
    if (guesses.length > applied.current) {
      const fresh = guesses.slice(applied.current);
      applied.current = guesses.length;
      setForest((f) => fresh.reduce((acc, g) => addBoardGuessToAll(dictionary, acc, g), f));
    }
    // guesses is derived from board each render; its length and the round drive updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, guesses.length, dictionary]);

  // Whenever another Player's visible tiles change (a flip, or a guess with face-up letters), every
  // scenario takes in the new tiles. The player's edits to flipped squares are kept.
  useEffect(() => {
    setForest((f) => syncFlipped(dictionary, f, source));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey, dictionary]);

  return (
    <PracticeHUD
      dictionary={dictionary}
      allowed={allowed}
      forest={forest}
      onChange={setForest}
      boardGuesses={guesses}
      flippedSource={source}
    />
  );
});
