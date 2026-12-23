import { useEffect, useRef, useState } from 'react';
import {
  addBoardGuessToAll,
  addTree,
  applyClues,
  clueRows,
  cluesFromRows,
  newClues,
  type BoardGuess,
  type Forest,
  type MaskedTile,
  type Pattern,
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
  /** The other Players' boards, masked. Their visible letters become clues about the shared word. */
  others?: readonly { board: readonly { tiles: readonly MaskedTile[] }[] }[];
  /** Resets the Trees when the Round changes. */
  round: number;
}

/** Practice_HUD for Party_Mode, built from the masked view only (Req 9.2, 9.5). */
export function PartyHud({ dictionary, allowed, board, others = [], round }: PartyHudProps) {
  const guesses = visibleGuesses(board);
  const rows = others.flatMap((p) => p.board.map((r) => r.tiles));
  const clues = cluesFromRows(rows);
  const cluesKey = JSON.stringify(clues);
  const [forest, setForest] = useState<Forest>(() => applyClues(dictionary, addTree(dictionary, [], guesses), clues));
  const applied = useRef(guesses.length);
  const appliedClues = useRef(clues);
  const lastRound = useRef(round);

  useEffect(() => {
    if (lastRound.current !== round || guesses.length < applied.current) {
      lastRound.current = round;
      applied.current = guesses.length;
      appliedClues.current = clues;
      setForest(applyClues(dictionary, addTree(dictionary, [], guesses), clues));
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

  // Newly visible letters on other boards (a flip, or a guess with face-up letters) update every scenario.
  // Only what is new is applied, so letters the player has restored stay restored.
  useEffect(() => {
    const delta = newClues(appliedClues.current, clues);
    appliedClues.current = clues;
    setForest((f) => applyClues(dictionary, f, delta));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cluesKey, dictionary]);

  return (
    <PracticeHUD
      dictionary={dictionary}
      allowed={allowed}
      forest={forest}
      onChange={setForest}
      boardGuesses={guesses}
      clues={clues}
      flippedRows={clueRows(rows)}
    />
  );
}